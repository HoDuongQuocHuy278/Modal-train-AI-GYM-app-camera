from datetime import datetime, timezone
import logging
from typing import Any, Optional

from fastapi import HTTPException, Request, status
from fastapi.responses import JSONResponse

from app.config import settings
from app.utils.path_utils import mask_source_uri


class CustomException:
    def __init__(self, message: str, status_code: Any, details: Optional[Any] = None):
        self.status_code = status_code
        self.message = mask_source_uri(str(message)) if message else ""
        self.details = (
            mask_source_uri(str(details))
            if (details is not None and not settings.is_production)
            else None
        )

    def to_dict(self) -> dict:
        payload = {
            "status_code": self.status_code,
            "message": self.message,
            "details": self.details,
            "timestamp": datetime.now(timezone.utc).isoformat(),
        }
        return payload


async def http_exception_handler(request: Request, exc: HTTPException):
    return JSONResponse(
        status_code=exc.status_code,
        content=CustomException(
            message=str(exc.detail),
            status_code=exc.status_code,
            details=None,
        ).to_dict(),
    )


async def global_exception_handler(request: Request, exc: Exception):
    safe_path = mask_source_uri(str(request.url))
    logging.exception(f"Global Exception Caught on [{request.method}] {safe_path}")

    return JSONResponse(
        status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
        content=CustomException(
            message="Internal Server Error",
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            details=str(exc),
        ).to_dict(),
    )
