"""
Text-to-Speech (TTS) Service

Uses local Piper TTS binary/model to convert AI text questions into WAV audio streams.
Returns base64-encoded audio for automatic browser playback over WebSocket.
"""

import asyncio
import base64
import logging
import os
import shutil
import subprocess
import tempfile
import wave
import math
from typing import Any

from app.core.config import get_settings

settings = get_settings()
logger = logging.getLogger(__name__)


class TextToSpeechService:
    """
    Local Text-To-Speech engine using Piper TTS with audio synthesis fallback.
    """

    async def text_to_audio_base64(self, text: str) -> dict[str, Any]:
        """
        Converts text string into base64 encoded audio string (WAV format).
        """
        if not text or not text.strip():
            return {"audio_base64": "", "format": "wav", "status": "empty"}

        return await asyncio.to_thread(self._synthesize_sync, text)

    def _synthesize_sync(self, text: str) -> dict[str, Any]:
        piper_exe = settings.PIPER_EXECUTABLE
        model_path = settings.PIPER_MODEL_PATH

        # Try executing local Piper CLI if installed and configured
        if model_path and os.path.exists(model_path) and shutil.which(piper_exe):
            try:
                with tempfile.NamedTemporaryFile(suffix=".wav", delete=False) as tmp_out:
                    out_path = tmp_out.name

                cmd = [
                    piper_exe,
                    "--model", model_path,
                    "--output_file", out_path
                ]
                if settings.PIPER_CONFIG_PATH and os.path.exists(settings.PIPER_CONFIG_PATH):
                    cmd.extend(["--config", settings.PIPER_CONFIG_PATH])

                proc = subprocess.Popen(
                    cmd,
                    stdin=subprocess.PIPE,
                    stdout=subprocess.PIPE,
                    stderr=subprocess.PIPE,
                    text=True
                )
                stdout, stderr = proc.communicate(input=text)

                if proc.returncode == 0 and os.path.exists(out_path) and os.path.getsize(out_path) > 0:
                    with open(out_path, "rb") as audio_f:
                        audio_data = audio_f.read()
                    b64_audio = base64.b64encode(audio_data).decode("utf-8")

                    try:
                        os.remove(out_path)
                    except OSError:
                        pass

                    return {
                        "audio_base64": b64_audio,
                        "format": "wav",
                        "status": "success",
                        "provider": "piper"
                    }
                else:
                    logger.warning(f"Piper execution failed: {stderr}")
            except Exception as e:
                logger.error(f"Piper TTS synthesis error: {e}")

        # Fallback synthesis: Create a lightweight synthetic tone sequence (for fallback testing)
        logger.info("Piper TTS model not configured/found. Using synthetic audio fallback.")
        fallback_wav = self._generate_synthetic_speech_wave(text)
        b64_fallback = base64.b64encode(fallback_wav).decode("utf-8")

        return {
            "audio_base64": b64_fallback,
            "format": "wav",
            "status": "fallback",
            "provider": "synthetic_fallback"
        }

    def _generate_synthetic_speech_wave(self, text: str) -> bytes:
        """
        Generates a valid audio WAV file with pleasant subtle speech indicator tone pattern
        so browser audio player receives valid audio even when local Piper binary is unconfigured.
        """
        sample_rate = 16000
        duration_per_char = 0.05
        duration = min(6.0, max(1.0, len(text) * duration_per_char))
        num_samples = int(sample_rate * duration)

        with tempfile.NamedTemporaryFile(suffix=".wav", delete=False) as tmp_wave:
            wave_path = tmp_wave.name

        try:
            with wave.open(wave_path, "w") as wav_file:
                wav_file.setnchannels(1)  # Mono
                wav_file.setsampwidth(2)  # 16-bit PCM
                wav_file.setframerate(sample_rate)

                values = bytearray()
                for i in range(num_samples):
                    t = i / sample_rate
                    # Gentle 440Hz / 880Hz multi-tone pulse representing AI speech audio
                    sample = int(1000 * math.sin(2 * math.pi * 440 * t) * math.exp(-0.5 * (t % 0.4)))
                    values.extend(sample.to_bytes(2, byteorder="little", signed=True))

                wav_file.writeframes(values)

            with open(wave_path, "rb") as f:
                return f.read()
        finally:
            if os.path.exists(wave_path):
                try:
                    os.remove(wave_path)
                except OSError:
                    pass
