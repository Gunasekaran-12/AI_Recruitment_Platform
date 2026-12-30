"""
Outbound Webhook Dispatcher Service
Emits platform event notifications (interview.completed, interview.flagged, candidate.hired)
to external webhooks with signature signing.
"""

import hmac
import hashlib
import json
import logging
import time
import httpx
from typing import Any
from app.core.config import get_settings

logger = logging.getLogger(__name__)
settings = get_settings()


class WebhookService:
    def __init__(self):
        self.webhook_url = None
        self.secret_key = settings.WEBHOOK_SECRET or settings.JWT_SECRET_KEY

    async def dispatch_event(
        self,
        event_name: str,
        payload: dict[str, Any],
        target_url: str | None = None
    ) -> bool:
        """
        Dispatches event JSON payload to external webhook URL.
        """
        url = target_url or self.webhook_url
        if not url:
            logger.info(f"Webhook event '{event_name}' emitted locally (no external URL configured).")
            return True

        timestamp = str(int(time.time()))
        body_bytes = json.dumps(payload).encode("utf-8")
        signature = hmac.new(
            self.secret_key.encode("utf-8"),
            msg=timestamp.encode("utf-8") + b"." + body_bytes,
            digestmod=hashlib.sha256
        ).hexdigest()

        headers = {
            "Content-Type": "application/json",
            "X-Signature-Timestamp": timestamp,
            "X-Signature-256": signature,
            "X-Event-Name": event_name
        }

        try:
            async with httpx.AsyncClient() as client:
                resp = await client.post(url, content=body_bytes, headers=headers, timeout=5.0)
                logger.info(f"Webhook '{event_name}' sent to {url} - Status: {resp.status_code}")
                return resp.is_success
        except Exception as e:
            logger.warning(f"Failed to dispatch webhook event '{event_name}' to {url}: {e}")
            return False


webhook_service = WebhookService()
