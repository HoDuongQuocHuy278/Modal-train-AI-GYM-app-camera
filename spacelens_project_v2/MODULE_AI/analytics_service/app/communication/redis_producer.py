import json
import logging

from app.core.redis import redis_client

logger = logging.getLogger("AnalyticsService.RedisProducer")


class RedisProducer:
    def __init__(self, max_queue_len: int = 1000):
        self.redis_client = redis_client
        self.max_queue_len = max_queue_len

    def publish(self, stream_name: str, message: dict):
        try:
            payload = json.dumps(message, ensure_ascii=False)
            logger.debug(f"Publishing to stream '{stream_name}': {payload[:200]}")
            return self.redis_client.xadd(
                name=stream_name,
                fields={"payload": payload},
                maxlen=self.max_queue_len,
            )
        except Exception as e:
            raise RuntimeError(f"Error publishing to Redis stream '{stream_name}': {str(e)}")

    def record_recent_event(self, camera_id: str, message: dict, max_events: int = 50) -> None:
        """Cache recent real Zone/Dwell events for Frontend live timeline polling (best-effort)."""
        try:
            key = f"analytics_events:{camera_id}"
            payload = json.dumps(message, ensure_ascii=False)
            self.redis_client.lpush(key, payload)
            self.redis_client.ltrim(key, 0, max_events - 1)
            self.redis_client.expire(key, 300)
        except Exception as exc:
            logger.debug(f"Skipped caching recent event for {camera_id}: {exc}")
