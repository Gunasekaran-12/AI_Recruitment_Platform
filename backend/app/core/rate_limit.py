"""
Sliding-Window Rate Limiter for Sensitive Endpoints

Protects authentication and registration endpoints against brute-force
and credential-stuffing attacks using a per-client sliding window.
"""

from collections import defaultdict, deque
import time
import asyncio
from fastapi import HTTPException, Request, status

from app.core.config import get_settings


class SlidingWindowRateLimiter:
    """Thread/async-safe per-key sliding window rate limiter."""

    def __init__(self, window_seconds: int = 60) -> None:
        self.window_seconds = window_seconds
        self._hits: dict[str, deque[float]] = defaultdict(deque)
        self._lock = asyncio.Lock()
        self._override_limit: int | None = None

    def get_limit(self) -> int:
        if self._override_limit is not None:
            return self._override_limit
        return max(1, int(get_settings().RATE_LIMIT_AUTH_PER_MINUTE))

    async def reset(self) -> None:
        async with self._lock:
            self._hits.clear()

    async def check(self, key: str, limit: int | None = None) -> None:
        now = time.monotonic()
        effective_limit = limit if limit is not None else self.get_limit()
        cutoff = now - self.window_seconds

        async with self._lock:
            bucket = self._hits[key]
            while bucket and bucket[0] <= cutoff:
                bucket.popleft()

            if len(bucket) >= effective_limit:
                retry_after = max(1, int(self.window_seconds - (now - bucket[0])) + 1)
                raise HTTPException(
                    status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                    detail="Too many authentication attempts. Please try again shortly.",
                    headers={"Retry-After": str(retry_after)},
                )

            bucket.append(now)


auth_rate_limiter = SlidingWindowRateLimiter(window_seconds=60)


def _client_ip(request: Request) -> str:
    forwarded = request.headers.get("x-forwarded-for")
    if forwarded:
        return forwarded.split(",")[0].strip()
    if request.client and request.client.host:
        return request.client.host
    return "unknown"


async def enforce_auth_rate_limit(request: Request) -> None:
    """FastAPI dependency enforcing sliding-window rate limits per route & client IP."""
    key = f"{request.url.path}:{_client_ip(request)}"
    await auth_rate_limiter.check(key)
