"""
Speech-to-Text (STT) Service

Uses local Whisper engine to convert candidate spoken audio into text.
Supports WebM, WAV, OGG, and raw PCM audio formats.
"""

import asyncio
import logging
import os
import tempfile
from typing import Any

from app.core.config import get_settings

settings = get_settings()
logger = logging.getLogger(__name__)

# Global model instance cache
_whisper_model = None


def _load_whisper_model():
    global _whisper_model
    if _whisper_model is None:
        try:
            import whisper
            logger.info(f"Loading local Whisper model: {settings.WHISPER_MODEL}")
            _whisper_model = whisper.load_model(settings.WHISPER_MODEL)
        except ImportError:
            logger.warning("`openai-whisper` package is not installed. STT will fall back to mock speech decoder.")
            _whisper_model = "mock"
        except Exception as e:
            logger.error(f"Failed to load local Whisper model '{settings.WHISPER_MODEL}': {e}")
            _whisper_model = "mock"
    return _whisper_model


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
        Transcribes raw audio bytes into text asynchronously using local Whisper.
        """
        if not audio_bytes or len(audio_bytes) < 100:
            return {"text": "", "status": "empty", "error": None}

        # Run CPU/GPU bound transcription in a thread worker
        return await asyncio.to_thread(self._transcribe_sync, audio_bytes, file_extension)

    def _transcribe_sync(self, audio_bytes: bytes, file_extension: str) -> dict[str, Any]:
        model = _load_whisper_model()

        # Temporary audio file path
        with tempfile.NamedTemporaryFile(suffix=file_extension, delete=False) as tmp_file:
            tmp_path = tmp_file.name
            tmp_file.write(audio_bytes)

        try:
            if model == "mock":
                # Fallback if whisper isn't installed locally
                logger.warning("Whisper model not loaded locally.")
                return {
                    "text": "",
                    "status": "warning",
                    "error": "Whisper library not installed locally"
                }

            # Run Whisper transcription
            result = model.transcribe(tmp_path, fp16=False)
            text = result.get("text", "").strip()

            return {
                "text": text,
                "status": "success",
                "language": result.get("language", "en"),
                "error": None
            }

        except Exception as e:
            logger.error(f"STT Transcription error: {e}")
            return {
                "text": "",
                "status": "error",
                "error": str(e)
            }
        finally:
            if os.path.exists(tmp_path):
                try:
                    os.remove(tmp_path)
                except OSError:
                    pass
