import time

from app.communication.redis_producer import RedisProducer
from app.schemas.analytics_event import (
    DwellEventPayload,
    HeatmapEventPayload,
    ZoneEventPayload,
)


class EventDispatcher:
    def __init__(
        self,
        producer: RedisProducer,
        zone_stream: str,
        dwell_stream: str,
        dwell_ping_stream: str,
        heatmap_stream: str,
        heatmap_interval_sec: float,
    ):
        self._producer = producer
        self._zone_stream = zone_stream
        self._dwell_stream = dwell_stream
        self._dwell_ping_stream = dwell_ping_stream
        self._heatmap_stream = heatmap_stream
        self._heatmap_interval_sec = heatmap_interval_sec
        self._last_sent: dict[tuple[str, str], float] = {}

    def dispatch(self, event) -> None:
        if isinstance(event, ZoneEventPayload):
            payload = event.model_dump()
            self._producer.publish(self._zone_stream, payload)
            if hasattr(self._producer, "record_recent_event"):
                self._producer.record_recent_event(event.camera_id, payload)
        elif isinstance(event, DwellEventPayload):
            payload = event.model_dump()
            stream = (
                self._dwell_ping_stream
                if event.event_type == "dwell_ping"
                else self._dwell_stream
            )
            self._producer.publish(stream, payload)
            if hasattr(self._producer, "record_recent_event"):
                self._producer.record_recent_event(event.camera_id, payload)
        elif isinstance(event, HeatmapEventPayload):
            self._dispatch_heatmap(event)
        else:
            raise TypeError(f"EventDispatcher: unknown event payload type: {type(event)!r}")

    def _dispatch_heatmap(self, event: HeatmapEventPayload) -> None:
        key = (event.event_type, event.camera_id)
        now = time.monotonic()
        last = self._last_sent.get(key, 0.0)
        if now - last < self._heatmap_interval_sec:
            return
        self._last_sent[key] = now
        self._producer.publish(self._heatmap_stream, event.model_dump())
