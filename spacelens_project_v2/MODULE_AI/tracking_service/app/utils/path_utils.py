import logging
import os
import re
from typing import Optional, Tuple, Union

SourceTarget = Union[str, int]

_SENSITIVE_QUERY_RE = re.compile(
    r"([?&](?:password|passwd|pwd|pass|token|secret|auth)=)([^&#]*)",
    re.IGNORECASE,
)


def clean_raw_source(source_uri: Optional[str]) -> str:
    if source_uri is None:
        return ""
    return str(source_uri).strip().strip('"').strip("'")


def mask_source_uri(source_uri: Optional[str]) -> str:
    """Redact credentials in RTSP/HTTP URLs and query parameters before logging or returning."""
    cleaned = clean_raw_source(source_uri)
    if not cleaned:
        return ""

    # Redact sensitive query params regardless of scheme
    cleaned = _SENSITIVE_QUERY_RE.sub(r"\1***", cleaned)

    scheme_idx = cleaned.find("://")
    if scheme_idx == -1:
        return cleaned

    scheme = cleaned[: scheme_idx + 3]
    rest = cleaned[scheme_idx + 3 :]

    # Authority terminates at first '/', '?', or '#'
    auth_end = len(rest)
    for sep in ("/", "?", "#"):
        pos = rest.find(sep)
        if pos != -1 and pos < auth_end:
            auth_end = pos

    authority = rest[:auth_end]
    tail = rest[auth_end:]

    at_idx = authority.rfind("@")
    if at_idx == -1:
        return cleaned

    userinfo = authority[:at_idx]
    hostpart = authority[at_idx + 1 :]
    if ":" in userinfo:
        user, _ = userinfo.split(":", 1)
        masked_userinfo = f"{user}:***"
    else:
        masked_userinfo = "***"

    return f"{scheme}{masked_userinfo}@{hostpart}{tail}"


def parse_webcam_target(cleaned: str) -> Union[int, str]:
    """Parse webcam identifiers ('0', 'webcam:0', '/dev/video0') into OpenCV-compatible targets."""
    value = cleaned.strip()
    lower = value.lower()
    if lower.startswith("webcam://"):
        value = value[9:].strip("/")
    elif lower.startswith("webcam:"):
        value = value[7:].strip()

    if value.isdigit():
        return int(value)

    if re.fullmatch(r"/dev/video\d+", value):
        return value

    return value


def detect_source_type(cleaned: str, declared_type: Optional[str] = None) -> str:
    if declared_type:
        upper = declared_type.strip().upper()
        if upper in ("RTSP", "VIDEO_FILE", "WEBCAM"):
            return upper

    lower = cleaned.lower()
    if lower.startswith("rtsp://") or lower.startswith("rtsps://"):
        return "RTSP"

    if (
        lower.isdigit()
        or lower.startswith("webcam:")
        or lower.startswith("webcam://")
        or bool(re.fullmatch(r"/dev/video\d+", lower))
    ):
        return "WEBCAM"

    return "VIDEO_FILE"


def _candidate_roots() -> list[str]:
    tracking_root = os.path.dirname(
        os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
    )
    module_ai_root = os.path.dirname(tracking_root)
    roots = [tracking_root, module_ai_root, os.getcwd()]
    if os.path.isdir("/app/storage"):
        roots.append("/app/storage")
    # Deduplicate preserving order
    seen: list[str] = []
    for root in roots:
        norm = os.path.normpath(root)
        if norm not in seen:
            seen.append(norm)
    return seen


def resolve_path(source_uri: str, is_rtsp: bool = False) -> str:
    """Resolve Windows/Linux file paths cleanly without breaking RTSP or webcam sources."""
    cleaned = clean_raw_source(source_uri)
    if not cleaned:
        return ""

    if is_rtsp or cleaned.lower().startswith(("rtsp://", "rtsps://")):
        return cleaned

    slash_normalized = cleaned.replace("\\", "/")

    # Map host-side MODULE_AI/storage/... paths when running inside container
    marker = "module_ai/storage/"
    marker_idx = slash_normalized.lower().find(marker)
    if marker_idx != -1:
        tail = slash_normalized[marker_idx + len(marker) :].lstrip("/")
        container_candidate = f"/app/storage/{tail}"
        if os.path.exists(container_candidate):
            return container_candidate

    # Direct filesystem hit (absolute or relative to CWD)
    os_native = os.path.normpath(cleaned)
    if os.path.exists(os_native):
        return os.path.abspath(os_native)

    # Handle relative paths or mismatched Windows/Linux prefixes via candidate roots
    parts = [p for p in slash_normalized.split("/") if p and not p.endswith(":")]
    for root in _candidate_roots():
        rel_candidate = os.path.normpath(os.path.join(root, *parts)) if parts else root
        if os.path.exists(rel_candidate):
            logging.info(f"[PathUtils] Resolved '{cleaned}' -> '{rel_candidate}'")
            return os.path.abspath(rel_candidate)

        for i in range(1, len(parts)):
            sub_candidate = os.path.normpath(os.path.join(root, *parts[i:]))
            if os.path.exists(sub_candidate):
                logging.info(f"[PathUtils] Suffix-resolved '{cleaned}' -> '{sub_candidate}'")
                return os.path.abspath(sub_candidate)

    # Fall back to normalized path so missing files fail cleanly without hanging
    if marker_idx != -1 and os.path.isdir("/app/storage"):
        tail = slash_normalized[marker_idx + len(marker) :].lstrip("/")
        return f"/app/storage/{tail}"

    if parts:
        # Preserve Windows drive letter if provided on Windows, otherwise normalize slashes
        if os.path.isabs(cleaned):
            return os.path.normpath(cleaned)
        return os.path.normpath(os.path.join(_candidate_roots()[0], *parts))

    logging.warning(f"[PathUtils] Cannot resolve path '{cleaned}'")
    return cleaned


def normalize_source_uri(
    raw_url: str,
    stream_source_type: Optional[str] = None,
) -> Tuple[str, str, SourceTarget]:
    """
    Produce a canonical registry key, normalized source type, and OpenCV open target
    so /process, /status, /stopped, /snapshot, /live, and /test-connection always agree.
    """
    cleaned = clean_raw_source(raw_url)
    source_type = detect_source_type(cleaned, stream_source_type)

    if source_type == "RTSP":
        return cleaned, "RTSP", cleaned

    if source_type == "WEBCAM":
        target = parse_webcam_target(cleaned)
        canonical = f"webcam:{target}"
        return canonical, "WEBCAM", target

    resolved = resolve_path(cleaned, is_rtsp=False)
    # Use canonical normalized forward-slash form (case-folded only on Windows via normcase)
    canonical = os.path.normcase(os.path.normpath(resolved)).replace("\\", "/")
    return canonical, "VIDEO_FILE", resolved
