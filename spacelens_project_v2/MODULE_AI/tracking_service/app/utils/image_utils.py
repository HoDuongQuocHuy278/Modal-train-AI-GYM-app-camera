from typing import Optional
import cv2
import numpy as np


def letterbox(
    frame: np.ndarray,
    target_size: tuple = (640, 640),
    color: tuple = (114, 114, 114),
) -> tuple:
    if frame is None:
        return None, None

    h, w = frame.shape[:2]

    # Scale ratio
    r = min(target_size[0] / h, target_size[1] / w)

    # Resized dimensions before padding
    new_w = max(1, int(round(w * r)))
    new_h = max(1, int(round(h * r)))

    # Actual effective scaling ratios along X and Y axes
    ratio_w = new_w / float(w)
    ratio_h = new_h / float(h)

    # Padding offsets
    dw = (target_size[1] - new_w) / 2
    dh = (target_size[0] - new_h) / 2
    top = int(round(dh - 0.1))
    bottom = int(round(dh + 0.1))
    left = int(round(dw - 0.1))
    right = int(round(dw + 0.1))

    if (w, h) != (new_w, new_h):
        frame = cv2.resize(frame, (new_w, new_h), interpolation=cv2.INTER_LINEAR)

    frame = cv2.copyMakeBorder(
        frame, top, bottom, left, right, cv2.BORDER_CONSTANT, value=color
    )

    meta = {
        "original_w": int(w),
        "original_h": int(h),
        "scale": float(r),
        "ratio_w": float(ratio_w),
        "ratio_h": float(ratio_h),
        "pad_left": int(left),
        "pad_top": int(top),
        "resized_w": int(new_w),
        "resized_h": int(new_h),
        "new_w": int(frame.shape[1]),
        "new_h": int(frame.shape[0]),
        "padded_w": int(frame.shape[1]),
        "padded_h": int(frame.shape[0]),
    }
    return frame, meta


def _clamp(val: float, lo: float, hi: float) -> float:
    return max(lo, min(hi, float(val)))


def unletterbox_bbox(
    bbox: list[float] | tuple[float, ...],
    meta: Optional[dict],
    coordinate_space: str = "letterbox",
) -> Optional[list[float]]:
    """
    Convert bounding box [x1, y1, x2, y2] from letterboxed model coordinates back to
    the original camera frame coordinate space [0..original_w, 0..original_h].

    If `coordinate_space == 'original'`, clamps to original frame bounds without
    applying reverse scaling/padding a second time.
    """
    if not bbox or len(bbox) != 4:
        return None

    x1, y1, x2, y2 = (float(v) for v in bbox)
    if not meta:
        return [x1, y1, x2, y2] if (x2 > x1 and y2 > y1) else None

    orig_w = float(meta.get("original_w") or 0)
    orig_h = float(meta.get("original_h") or 0)
    if orig_w <= 0 or orig_h <= 0:
        return [x1, y1, x2, y2] if (x2 > x1 and y2 > y1) else None

    if coordinate_space == "original":
        ox1 = _clamp(x1, 0.0, orig_w)
        oy1 = _clamp(y1, 0.0, orig_h)
        ox2 = _clamp(x2, 0.0, orig_w)
        oy2 = _clamp(y2, 0.0, orig_h)
        if ox2 <= ox1 or oy2 <= oy1:
            return None
        return [round(ox1, 2), round(oy1, 2), round(ox2, 2), round(oy2, 2)]

    pad_left = float(meta.get("pad_left") or 0.0)
    pad_top = float(meta.get("pad_top") or 0.0)
    ratio_w = float(meta.get("ratio_w") or meta.get("scale") or 1.0)
    ratio_h = float(meta.get("ratio_h") or meta.get("scale") or 1.0)
    if ratio_w <= 0 or ratio_h <= 0:
        return None

    ox1 = _clamp((x1 - pad_left) / ratio_w, 0.0, orig_w)
    oy1 = _clamp((y1 - pad_top) / ratio_h, 0.0, orig_h)
    ox2 = _clamp((x2 - pad_left) / ratio_w, 0.0, orig_w)
    oy2 = _clamp((y2 - pad_top) / ratio_h, 0.0, orig_h)

    if ox2 <= ox1 or oy2 <= oy1:
        return None

    return [round(ox1, 2), round(oy1, 2), round(ox2, 2), round(oy2, 2)]
