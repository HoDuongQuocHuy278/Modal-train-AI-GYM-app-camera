import logging
import math
import time
from typing import Any

import httpx

from app.config import settings

logger = logging.getLogger(__name__)


def resolve_zones_endpoint() -> str:
    """Resolve MODULE_BE zones endpoint honoring env vars and prefix consistency."""
    base = (settings.ZONE_API_URL or "").strip()
    if not base and settings.BACKEND_API_URL:
        prefix = (settings.PREFIX_API or "api/v1").strip("/")
        base = f"{settings.BACKEND_API_URL.rstrip('/')}/{prefix}"

    base = base.rstrip("/")
    if not base:
        base = "http://localhost:3500/api/v1"

    if base.endswith("/zones"):
        return base
    return f"{base}/zones"


def _is_valid_point_pair(pair: Any) -> bool:
    if not isinstance(pair, (list, tuple)) or len(pair) < 2:
        return False
    try:
        x = float(pair[0])
        y = float(pair[1])
        return math.isfinite(x) and math.isfinite(y)
    except (TypeError, ValueError):
        return False


def _normalize_zone_item(raw_zone: Any) -> dict | None:
    if not isinstance(raw_zone, dict):
        return None

    raw_points = raw_zone.get("points")
    if not isinstance(raw_points, list) or len(raw_points) < 3:
        return None

    clean_points: list[list[float]] = []
    for pair in raw_points:
        if not _is_valid_point_pair(pair):
            return None
        clean_points.append([float(pair[0]), float(pair[1])])

    zone_id = raw_zone.get("zone_id") or raw_zone.get("_id") or raw_zone.get("id") or raw_zone.get("name")
    if not zone_id:
        return None

    return {
        **raw_zone,
        "zone_id": str(zone_id),
        "points": clean_points,
        "is_active": True if raw_zone.get("is_active") is None else bool(raw_zone.get("is_active")),
    }


def extract_zones_payload(raw_json: Any) -> list[dict]:
    """
    Handle both NestJS TransformInterceptor wrapper `{ success, data: [...] }`
    and legacy bare array `[...]` safely with per-item schema validation.
    """
    items: Any = None
    if isinstance(raw_json, list):
        items = raw_json
    elif isinstance(raw_json, dict):
        if raw_json.get("success") is False:
            raise ValueError(raw_json.get("message") or "Backend reported zone fetch failure")
        items = raw_json.get("data")
    else:
        raise ValueError(f"Unexpected zones payload type: {type(raw_json).__name__}")

    if items is None:
        return []
    if not isinstance(items, list):
        raise ValueError(f"Expected zones list inside 'data', got {type(items).__name__}")

    normalized: list[dict] = []
    for idx, entry in enumerate(items):
        valid = _normalize_zone_item(entry)
        if valid is None:
            logger.warning(f"[ZoneClient] Skipping malformed zone item at index {idx}")
            continue
        normalized.append(valid)
    return normalized


def fetch_zones(camera_id: str) -> list[dict]:
    endpoint = resolve_zones_endpoint()
    max_attempts = max(1, int(settings.ZONE_API_MAX_RETRIES) + 1)
    backoff = max(0.0, float(settings.ZONE_API_RETRY_BACKOFF_SEC))

    last_error: Exception | None = None
    for attempt in range(1, max_attempts + 1):
        try:
            response = httpx.get(
                endpoint,
                params={"camera_id": camera_id},
                timeout=settings.ZONE_API_TIMEOUT_SEC,
            )
            response.raise_for_status()
            return extract_zones_payload(response.json())
        except Exception as exc:
            last_error = exc
            if attempt < max_attempts:
                logger.warning(
                    f"[ZoneClient] Attempt {attempt}/{max_attempts} failed for {camera_id} ({endpoint}): {exc}"
                )
                if backoff > 0:
                    time.sleep(backoff * attempt)

    assert last_error is not None
    raise last_error
