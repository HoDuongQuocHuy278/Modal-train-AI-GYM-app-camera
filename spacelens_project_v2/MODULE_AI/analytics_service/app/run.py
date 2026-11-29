import json
import logging
import threading
import time

from pydantic import ValidationError

from app.communication.event_dispatcher import EventDispatcher
from app.communication.redis_consumer import RedisConsumer
from app.communication.redis_producer import RedisProducer
from app.config import settings
from app.core.analyzer_registry import CameraAnalyzerRegistry
from app.processor import process_event
from app.schemas.tracking_event import TrackingEventSchema
from app.utils.zone_provider import ZoneProvider

logger = logging.getLogger("AnalyticsService")


def _wait_with_backoff(backoff: float, stop_event: threading.Event | None) -> None:
    if stop_event is not None:
        stop_event.wait(backoff)
    else:
        time.sleep(backoff)


def run_analytics(stop_event: threading.Event | None = None):
    consumer = RedisConsumer(
        stream=settings.REDIS_INPUT_STREAM,
        group=settings.REDIS_INPUT_GROUP,
        consumer_name=settings.REDIS_INPUT_CONSUMER,
    )
    producer = RedisProducer()
    dispatcher = EventDispatcher(
        producer,
        zone_stream=settings.REDIS_ZONE_EVENT_STREAM,
        dwell_stream=settings.REDIS_DWELL_EVENT_STREAM,
        dwell_ping_stream=settings.REDIS_DWELL_PING_STREAM,
        heatmap_stream=settings.REDIS_HEATMAP_STREAM,
        heatmap_interval_sec=settings.HEATMAP_PUBLISH_INTERVAL_SEC,
    )
    zone_provider = ZoneProvider()
    registry = CameraAnalyzerRegistry(
        zone_provider,
        default_w=settings.DEFAULT_FRAME_WIDTH,
        default_h=settings.DEFAULT_FRAME_HEIGHT,
        dwell_iou_threshold=settings.DWELL_IOU_THRESHOLD,
        dwell_time_threshold_sec=settings.DWELL_TIME_THRESHOLD_SEC,
        ping_threshold=settings.DWELL_PING_ALERT_THRESHOLD_SEC,
    )

    logger.info(f"Analytics Service listening on Redis Stream: {settings.REDIS_INPUT_STREAM}")
    backoff = float(settings.REDIS_RECONNECT_INITIAL_SEC)

    while stop_event is None or not stop_event.is_set():
        try:
            for message_id, raw_payload in consumer.read():
                if stop_event is not None and stop_event.is_set():
                    break
                backoff = float(settings.REDIS_RECONNECT_INITIAL_SEC)
                if not raw_payload:
                    consumer.ack(message_id)
                    continue
                try:
                    event = TrackingEventSchema.model_validate_json(raw_payload)
                    process_event(event, registry, dispatcher)
                    consumer.ack(message_id)
                except (ValidationError, json.JSONDecodeError) as e:
                    logger.error(f"Invalid tracking event, skipping: {e}")
                    consumer.ack(message_id)
                except Exception as e:
                    logger.error(f"Error processing message {message_id}: {e}")
            backoff = float(settings.REDIS_RECONNECT_INITIAL_SEC)
        except Exception as redis_err:
            err_text = str(redis_err)
            if "NOGROUP" in err_text:
                logger.warning("Redis stream group missing, recreating consumer group...")
                consumer.ensure_group()
            else:
                logger.warning(
                    f"Redis connection/read error ({redis_err}). Retrying in {backoff:.1f}s..."
                )
            _wait_with_backoff(backoff, stop_event)
            backoff = min(backoff * 2.0, float(settings.REDIS_RECONNECT_MAX_SEC))
            consumer.ensure_group()
