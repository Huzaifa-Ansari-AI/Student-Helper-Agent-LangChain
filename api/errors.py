"""Standard API error envelope and safe exception handlers."""

from __future__ import annotations

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from starlette.exceptions import HTTPException as StarletteHTTPException

from config.logging import get_logger, log_exception

from .schemas import ErrorDetail, ErrorResponse

INTERNAL_ERROR_CODE = "INTERNAL_ERROR"
INTERNAL_ERROR_MESSAGE = "Something went wrong. Please try again."
NOT_FOUND_MESSAGE = "The requested resource was not found."
VALIDATION_MESSAGE = "The request could not be validated."


class ApiError(Exception):
    """A user-safe API failure mapped to the standard error envelope."""

    def __init__(
        self,
        status_code: int,
        code: str,
        message: str,
        details: list[ErrorDetail] | None = None,
    ) -> None:
        super().__init__(message)
        self.status_code = status_code
        self.code = code
        self.message = message
        self.details = details or []


def error_response(
    status_code: int,
    code: str,
    message: str,
    details: list[ErrorDetail] | None = None,
) -> JSONResponse:
    """Build a JSON response that always uses the standard envelope."""
    payload = ErrorResponse(
        error={"code": code, "message": message, "details": details or []}
    )
    return JSONResponse(status_code=status_code, content=payload.model_dump(mode="json"))


def _safe_validation_details(exc: RequestValidationError) -> list[ErrorDetail]:
    """Extract field locations and error types without echoing input values."""
    details: list[ErrorDetail] = []
    for item in exc.errors():
        location = ".".join(str(part) for part in item.get("loc", ())) or "request"
        error_type = str(item.get("type", "invalid"))
        details.append(ErrorDetail(location=location[:120], code=error_type[:64]))
    return details


def install_error_handlers(app: FastAPI) -> None:
    """Attach global handlers that never expose stack traces or secrets."""

    @app.exception_handler(ApiError)
    async def handle_api_error(_: Request, exc: ApiError) -> JSONResponse:
        return error_response(exc.status_code, exc.code, exc.message, exc.details)

    @app.exception_handler(RequestValidationError)
    async def handle_validation_error(
        _: Request, exc: RequestValidationError
    ) -> JSONResponse:
        return error_response(
            422, "VALIDATION_ERROR", VALIDATION_MESSAGE, _safe_validation_details(exc)
        )

    @app.exception_handler(StarletteHTTPException)
    async def handle_http_error(
        _: Request, exc: StarletteHTTPException
    ) -> JSONResponse:
        if exc.status_code == 404:
            return error_response(404, "NOT_FOUND", NOT_FOUND_MESSAGE)
        if exc.status_code == 405:
            return error_response(405, "METHOD_NOT_ALLOWED", "Method not allowed.")
        return error_response(
            exc.status_code, INTERNAL_ERROR_CODE, INTERNAL_ERROR_MESSAGE
        )

    @app.exception_handler(Exception)
    async def handle_unexpected_error(request: Request, exc: Exception) -> JSONResponse:
        request_id = getattr(getattr(request, "state", None), "request_id", None)
        log_exception(
            get_logger("student_helper.api.errors"),
            "unhandled api error",
            exc,
            path=request.url.path,
            method=request.method,
            request_id=request_id,
        )
        return error_response(500, INTERNAL_ERROR_CODE, INTERNAL_ERROR_MESSAGE)
