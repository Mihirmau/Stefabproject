import json
import time
from typing import Optional, Any
from loguru import logger
from app.config import settings

# Global in-memory cache dictionary as fallback
_memory_cache = {}

# Try Redis connection
_redis_client = None
try:
    import redis
    _redis_client = redis.Redis.from_url(settings.REDIS_URL, decode_responses=True, socket_timeout=2)
    _redis_client.ping()
    logger.info("Connected to Redis successfully for forecast caching.")
except Exception as e:
    logger.warning(f"Redis not available ({e}). Using in-memory caching fallback.")
    _redis_client = None


def is_redis_healthy() -> bool:
    """Check Redis health status."""
    if _redis_client is None:
        return False
    try:
        return _redis_client.ping()
    except Exception:
        return False


def get_cache(key: str) -> Optional[Any]:
    """Retrieve value from Redis or in-memory fallback."""
    if _redis_client:
        try:
            val = _redis_client.get(key)
            if val:
                return json.loads(val)
        except Exception as e:
            logger.warning(f"Redis get error: {e}")

    # In-memory fallback
    entry = _memory_cache.get(key)
    if entry:
        val, expiry = entry
        if time.time() < expiry:
            return val
        else:
            del _memory_cache[key]
    return None


def set_cache(key: str, data: Any, ttl_seconds: int = None) -> None:
    """Store value in Redis or in-memory fallback with TTL."""
    ttl = ttl_seconds or settings.FORECAST_CACHE_TTL_SECONDS
    # default=str converts datetime/date values (e.g. forecast generated_at) to ISO strings
    json_data = json.dumps(data, default=str)

    if _redis_client:
        try:
            _redis_client.setex(key, ttl, json_data)
            return
        except Exception as e:
            logger.warning(f"Redis set error: {e}")

    # In-memory fallback
    _memory_cache[key] = (data, time.time() + ttl)


def invalidate_cache_pattern(pattern: str) -> None:
    """Invalidate keys matching a prefix or pattern."""
    if _redis_client:
        try:
            keys = _redis_client.keys(pattern)
            if keys:
                _redis_client.delete(*keys)
        except Exception as e:
            logger.warning(f"Redis delete pattern error: {e}")

    # In-memory cleanup
    prefix = pattern.replace("*", "")
    to_delete = [k for k in _memory_cache if k.startswith(prefix)]
    for k in to_delete:
        del _memory_cache[k]


def flush_all_cache() -> int:
    """
    Completely wipes ALL cached data — both Redis and the in-memory dict.
    Called immediately after any successful data import so the next dashboard
    load always hits the database fresh.
    Returns number of keys deleted.
    """
    global _memory_cache
    count = 0

    if _redis_client:
        try:
            _redis_client.flushdb()
            logger.info("cache cleared after import: Redis flushed all keys.")
        except Exception as e:
            logger.warning(f"Redis flushdb error: {e}")

    # Clear in-memory dict entirely
    count = len(_memory_cache)
    _memory_cache = {}
    logger.info(f"cache cleared after import: In-memory cache wiped ({count} keys removed).")
    return count
