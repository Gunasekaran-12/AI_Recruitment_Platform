"""
Redis Connection & Session Store Manager
Provides async Redis client with in-memory fallback for high availability.
"""

import json
import logging
from typing import Any

logger = logging.getLogger(__name__)

# Memory fallback store in case Redis server is unreachable
_memory_store: dict[str, str] = {}


class RedisStore:
    def __init__(self):
        self.redis_client = None
        self._is_connected = False

    async def connect(self, redis_url: str = "redis://localhost:6379/0"):
        try:
            import redis.asyncio as aioredis
            self.redis_client = aioredis.from_url(
                redis_url,
                encoding="utf-8",
                decode_responses=True,
                socket_timeout=2.0
            )
            await self.redis_client.ping()
            self._is_connected = True
            logger.info("Connected to Redis successfully")
        except Exception as e:
            logger.warning(f"Redis connection unavailable ({e}); utilizing in-memory session cache.")
            self._is_connected = False

    async def set(self, key: str, value: Any, ttl: int | None = 86400):
        val_str = json.dumps(value) if not isinstance(value, str) else value
        if self._is_connected and self.redis_client:
            try:
                if ttl:
                    await self.redis_client.setex(key, ttl, val_str)
                else:
                    await self.redis_client.set(key, val_str)
                return
            except Exception as e:
                logger.warning(f"Redis set failed ({e}), writing to memory fallback.")
        _memory_store[key] = val_str

    async def get(self, key: str) -> Any | None:
        val_str = None
        if self._is_connected and self.redis_client:
            try:
                val_str = await self.redis_client.get(key)
            except Exception as e:
                logger.warning(f"Redis get failed ({e}), reading from memory fallback.")
        
        if val_str is None:
            val_str = _memory_store.get(key)
            
        if val_str:
            try:
                return json.loads(val_str)
            except Exception:
                return val_str
        return None

    async def delete(self, key: str):
        if self._is_connected and self.redis_client:
            try:
                await self.redis_client.delete(key)
            except Exception:
                pass
        _memory_store.pop(key, None)

    async def ping(self) -> bool:
        if self._is_connected and self.redis_client:
            try:
                await self.redis_client.ping()
                return True
            except Exception:
                return False
        return True  # Memory fallback is alive


redis_store = RedisStore()
