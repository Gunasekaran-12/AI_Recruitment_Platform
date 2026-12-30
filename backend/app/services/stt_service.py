"""
Speech-to-Text (STT) Service

Uses local faster-whisper (with openai-whisper fallback) to convert candidate
spoken audio into text. Supports WebM, WAV, OGG, MP3, MP4, and M4A formats.
"""

import asyncio
import logging
import os
import tempfile
from typing import Any

from app.core.config import get_settings

settings = get_settings()
logger = logging.getLogger(__name__)

ALLOWED_AUDIO_EXTENSIONS = {".webm", ".wav", ".ogg", ".mp3", ".m4a", ".mp4"}
MAX_AUDIO_BYTES = 15 * 1024 * 1024  # 15 MB per utterance payload

# Global model instance cache: (backend_kind, model_instance)
_whisper_model_cache: tuple[str, Any] | None = None


def _load_whisper_model() -> tuple[str, Any]:
    global _whisper_model_cache
    if _whisper_model_cache is None:
        try:
            from faster_whisper import WhisperModel
            logger.info(f"Loading local faster-whisper model: {settings.WHISPER_MODEL}")
            model = WhisperModel(settings.WHISPER_MODEL, device="cpu", compute_type="int8")
            _whisper_model_cache = ("faster_whisper", model)
            return _whisper_model_cache
        except Exception as fw_err:
            logger.debug(f"faster-whisper load skipped/failed: {fw_err}")

        try:
            import whisper
            logger.info(f"Loading local openai-whisper model: {settings.WHISPER_MODEL}")
            model = whisper.load_model(settings.WHISPER_MODEL)
            _whisper_model_cache = ("openai_whisper", model)
            return _whisper_model_cache
        except Exception as ow_err:
            logger.warning(f"No local Whisper backend available ({ow_err}); falling back cleanly.")
            _whisper_model_cache = ("unavailable", None)

    return _whisper_model_cache


class SpeechToTextService:
    """
    Handles local Whisper speech recognition for candidate voice input.
    """

    async def transcribe_audio_bytes(
        self,
        audio_bytes: bytes,
        file_extension: str = ".webm"
    ) -> dict[str, Any]:
        """
        Transcribes raw audio bytes into text asynchronously with timeout & size safeguards.
        """
        ext = (file_extension or ".webm").lower()
        if not ext.startswith("."):
            ext = f".{ext}"
        if ext not in ALLOWED_AUDIO_EXTENSIONS:
            return {"text": "", "status": "error", "error": f"Unsupported audio format: {ext}"}

        if not audio_bytes or len(audio_bytes) < 100:
            return {"text": "", "status": "empty", "error": None}

        if len(audio_bytes) > MAX_AUDIO_BYTES:
            return {
                "text": "",
                "status": "error",
                "error": f"Audio payload exceeds maximum limit ({MAX_AUDIO_BYTES // (1024 * 1024)}MB).",
            }

        try:
            return await asyncio.wait_for(
                asyncio.to_thread(self._transcribe_sync, audio_bytes, ext),
                timeout=30.0,
            )
        except asyncio.TimeoutError:
            logger.error("STT transcription timed out after 30s")
            return {"text": "", "status": "error", "error": "Speech transcription timed out."}

    def _transcribe_sync(self, audio_bytes: bytes, file_extension: str) -> dict[str, Any]:
        backend, model = _load_whisper_model()

        if backend == "unavailable" or model is None:
            return {
                "text": "",
                "status": "warning",
                "error": "Local Whisper model is not loaded",
            }

        with tempfile.NamedTemporaryFile(suffix=file_extension, delete=False) as tmp_file:
            tmp_path = tmp_file.name
            tmp_file.write(audio_bytes)

        try:
            if backend == "faster_whisper":
                segments, info = model.transcribe(tmp_path, beam_size=1, vad_filter=True)
                text = " ".join(seg.text.strip() for seg in segments if getattr(seg, "text", "").strip()).strip()
                return {
                    "text": text,
                    "status": "success" if text else "empty",
                    "language": getattr(info, "language", "en"),
                    "provider": "faster_whisper",
                    "error": None,
                }

            result = model.transcribe(tmp_path, fp16=False)
            text = result.get("text", "").strip()
            return {
                "text": text,
                "status": "success" if text else "empty",
                "language": result.get("language", "en"),
                "provider": "openai_whisper",
                "error": None,
            }

        except Exception as e:
            logger.warning(f"STT Transcription error: {e}")
            return {
                "text": "",
                "status": "error",
                "error": str(e),
            }
        finally:
            if os.path.exists(tmp_path):
                try:
                    os.remove(tmp_path)
                except OSError:
                    pass
