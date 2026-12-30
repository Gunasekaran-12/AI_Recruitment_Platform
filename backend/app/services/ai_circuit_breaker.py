"""
AI Provider Circuit Breaker
Implements resilient fallback chain: Google Gemini -> OpenAI GPT-4o -> Local Ollama (Llama3).
Surfaces serving provider metadata and latency for observability.
"""

import asyncio
import logging
import time
from typing import Any, Callable

from app.core.config import get_settings

logger = logging.getLogger(__name__)
settings = get_settings()


class AICircuitBreaker:
    def __init__(self):
        self.primary_provider = "gemini" if settings.GEMINI_API_KEY else "openai" if settings.OPENAI_API_KEY else "ollama"

    async def execute_completion(
        self,
        prompt: str,
        system_instruction: str = "You are an AI Recruitment Platform Assistant.",
        temperature: float = 0.7,
        max_tokens: int = 1000
    ) -> dict[str, Any]:
        """
        Executes completion across fallback chain: Gemini -> OpenAI -> Ollama.
        """
        start_time = time.time()
        errors = []

        # 1. Try Google Gemini API
        if settings.GEMINI_API_KEY:
            try:
                res = await asyncio.wait_for(
                    self._call_gemini(prompt, system_instruction, temperature, max_tokens),
                    timeout=15.0
                )
                latency = round((time.time() - start_time) * 1000, 2)
                return {
                    "text": res,
                    "provider_used": "gemini",
                    "model": settings.GEMINI_MODEL,
                    "latency_ms": latency,
                    "status": "success"
                }
            except Exception as e:
                logger.warning(f"Gemini API call failed/timed out: {e}. Falling back to OpenAI.")
                errors.append(f"Gemini: {str(e)}")

        # 2. Try OpenAI API
        if settings.OPENAI_API_KEY:
            try:
                res = await asyncio.wait_for(
                    self._call_openai(prompt, system_instruction, temperature, max_tokens),
                    timeout=10.0
                )
                latency = round((time.time() - start_time) * 1000, 2)
                return {
                    "text": res,
                    "provider_used": "openai",
                    "latency_ms": latency,
                    "status": "success"
                }
            except Exception as e:
                logger.warning(f"OpenAI API call failed/timed out: {e}. Falling back to Ollama.")
                errors.append(f"OpenAI: {str(e)}")

        # 3. Fallback to Local Ollama
        try:
            res = await asyncio.wait_for(
                self._call_ollama(prompt, system_instruction),
                timeout=15.0
            )
            latency = round((time.time() - start_time) * 1000, 2)
            return {
                "text": res,
                "provider_used": "ollama_llama3",
                "latency_ms": latency,
                "status": "success"
            }
        except Exception as e:
            logger.error(f"All AI providers in circuit breaker chain failed: {errors}. Local Ollama error: {e}")
            latency = round((time.time() - start_time) * 1000, 2)
            return {
                "text": "Unable to generate AI completion at this time. Please retry.",
                "provider_used": "none",
                "latency_ms": latency,
                "status": "error",
                "errors": errors + [f"Ollama: {str(e)}"]
            }

    async def _call_gemini(
        self,
        prompt: str,
        system_instruction: str,
        temperature: float,
        max_tokens: int = 1000,
    ) -> str:
        import httpx
        model_name = settings.GEMINI_MODEL or "gemini-3.5-flash-lite"
        url = f"https://generativelanguage.googleapis.com/v1beta/models/{model_name}:generateContent"
        payload = {
            "system_instruction": {"parts": [{"text": system_instruction}]},
            "contents": [{"role": "user", "parts": [{"text": prompt}]}],
            "generationConfig": {
                "temperature": temperature,
                "maxOutputTokens": max_tokens,
            },
        }
        async with httpx.AsyncClient() as client:
            resp = await client.post(
                url,
                headers={"x-goog-api-key": settings.GEMINI_API_KEY or ""},
                json=payload,
                timeout=14.0,
            )
            resp.raise_for_status()
            data = resp.json()
            candidates = data.get("candidates") or []
            if not candidates:
                raise ValueError("Gemini returned empty candidates list.")
            parts = candidates[0].get("content", {}).get("parts") or []
            texts = [p.get("text", "") for p in parts if isinstance(p, dict) and p.get("text")]
            if not texts:
                raise ValueError("Gemini returned empty text parts.")
            return "".join(texts).strip()

    async def _call_openai(self, prompt: str, system_instruction: str, temperature: float, max_tokens: int) -> str:
        import httpx
        url = "https://api.openai.com/v1/chat/completions"
        headers = {
            "Authorization": f"Bearer {settings.OPENAI_API_KEY}",
            "Content-Type": "application/json"
        }
        payload = {
            "model": "gpt-4o-mini",
            "messages": [
                {"role": "system", "content": system_instruction},
                {"role": "user", "content": prompt}
            ],
            "temperature": temperature,
            "max_tokens": max_tokens
        }
        async with httpx.AsyncClient() as client:
            resp = await client.post(url, headers=headers, json=payload, timeout=9.0)
            resp.raise_for_status()
            data = resp.json()
            return data["choices"][0]["message"]["content"]

    async def _call_ollama(self, prompt: str, system_instruction: str) -> str:
        import httpx
        url = f"{settings.OLLAMA_BASE_URL}/api/generate"
        payload = {
            "model": settings.OLLAMA_MODEL,
            "prompt": f"{system_instruction}\n\n{prompt}",
            "stream": False
        }
        async with httpx.AsyncClient() as client:
            resp = await client.post(url, json=payload, timeout=14.0)
            resp.raise_for_status()
            data = resp.json()
            return data.get("response", "")


ai_circuit_breaker = AICircuitBreaker()
