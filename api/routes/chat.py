"""Chat endpoints (non-streaming and SSE streaming)."""

from __future__ import annotations

import json
from queue import Empty, Queue
from threading import Thread
from typing import Any

from fastapi import APIRouter, Request
from fastapi.responses import StreamingResponse

from agent.errors import normalize_error_code
from agent.events import TOOL_END, TOOL_ERROR, TOOL_START
from agent.guardrails import validate_user_input
from config.logging import get_logger
from domain import ChatMessage, ChatRole, ChatSession
from persistence.chat_repositories import ChatRepositoryError, validate_session_id

from ..deps import ConversationDep, RuntimeDep
from ..errors import ApiError, error_response
from ..schemas import (
    ChatRegenerateRequest,
    ChatRequest,
    ChatResponse,
    ChatMessageResponse,
    ErrorDetail,
    ErrorResponse,
    StreamAssistantDeltaEvent,
    StreamErrorEvent,
    StreamFinalEvent,
    StreamSessionEvent,
    StreamToolEvent,
    ToolEventResponse,
)

router = APIRouter(tags=["chat"])
logger = get_logger("student_helper.api.chat")

_TOOL_EVENT_TYPES = frozenset({TOOL_START, TOOL_END, TOOL_ERROR})
_ERROR_RESPONSES = {
    400: {"model": ErrorResponse},
    404: {"model": ErrorResponse},
    500: {"model": ErrorResponse},
}


def _validate_chat_request(
    payload: ChatRequest,
) -> tuple[str, str | None]:
    """Validate and normalize input before any stream or model call."""
    guardrail = validate_user_input(payload.message)
    if not guardrail.allowed:
        raise ApiError(400, "VALIDATION_ERROR", guardrail.message)

    try:
        requested_id = (
            validate_session_id(payload.session_id)
            if payload.session_id is not None
            else None
        )
    except ChatRepositoryError as error:
        raise ApiError(400, "VALIDATION_ERROR", "Session id is invalid.") from error

    return guardrail.input_text, requested_id


def _resolve_session(conversation: ConversationDep, requested_id: str | None) -> ChatSession:
    """Return the requested session or create a new one."""
    session = (
        conversation.get_session(requested_id)
        if requested_id is not None
        else conversation.create_session()
    )
    if session is None:
        raise ApiError(404, "NOT_FOUND", "Session not found.")
    return session


def _tool_event_responses(result: Any) -> list[ToolEventResponse]:
    return [
        ToolEventResponse.model_validate(event.to_dict())
        for event in result.events
        if event.event_type in _TOOL_EVENT_TYPES
    ]


def _persist_and_build_response(
    *,
    conversation: ConversationDep,
    session_id: str,
    user_input: str,
    result: Any,
    request_id: str | None = None,
) -> ChatResponse:
    metadata = {"error_code": result.error_code} if result.error_code else {}
    turns = conversation.record_turn(session_id, user_input, result.message, metadata)
    if len(turns) != 2:
        raise ApiError(500, "INTERNAL_ERROR", "Something went wrong. Please try again.")

    logger.info(
        "chat_turn",
        extra={
            "extra_fields": {
                "request_id": request_id,
                "session_id": session_id,
                "success": result.success,
                "error_code": result.error_code,
                "latency_ms": result.latency_ms,
            }
        },
    )

    if not result.success:
        raise ApiError(
            500,
            normalize_error_code(result.error_code, "UNEXPECTED_ERROR"),
            result.message,
        )

    return ChatResponse(
        session_id=session_id,
        message=ChatMessageResponse.model_validate(turns[1]),
        tool_events=_tool_event_responses(result),
    )


def _sse(event_type: str, payload: dict[str, Any]) -> str:
    return f"event: {event_type}\ndata: {json.dumps(payload, ensure_ascii=False)}\n\n"


def _resolve_regenerate_target(
    messages: list[ChatMessage],
    requested_id: str | None,
) -> tuple[ChatMessage, ChatMessage]:
    """Return the assistant target and the user prompt that preceded it."""
    target_index: int | None = None
    if requested_id is not None:
        for index, message in enumerate(messages):
            if message.id == requested_id:
                target_index = index
                break
        if target_index is None or messages[target_index].role != ChatRole.ASSISTANT:
            raise ApiError(404, "NOT_FOUND", "Assistant message not found.")
    else:
        for index in range(len(messages) - 1, -1, -1):
            if messages[index].role == ChatRole.ASSISTANT:
                target_index = index
                break
        if target_index is None:
            raise ApiError(404, "NOT_FOUND", "No assistant message to regenerate.")

    prompt = next(
        (
            message
            for message in reversed(messages[:target_index])
            if message.role == ChatRole.USER
        ),
        None,
    )
    if prompt is None:
        raise ApiError(400, "VALIDATION_ERROR", "No user message to regenerate from.")
    return messages[target_index], prompt


@router.post("/chat/regenerate", response_model=ChatResponse, responses=_ERROR_RESPONSES)
def regenerate_chat(
    payload: ChatRegenerateRequest,
    request: Request,
    conversation: ConversationDep,
    runtime: RuntimeDep,
) -> ChatResponse:
    """Regenerate an assistant message in place from its preceding user prompt."""
    try:
        session_id = validate_session_id(payload.session_id)
    except ChatRepositoryError as error:
        raise ApiError(400, "VALIDATION_ERROR", "Session id is invalid.") from error

    session = conversation.get_session(session_id)
    if session is None:
        raise ApiError(404, "NOT_FOUND", "Session not found.")

    target, prompt = _resolve_regenerate_target(
        list(conversation.get_messages(session.id)), payload.message_id
    )

    guardrail = validate_user_input(prompt.content)
    if not guardrail.allowed:
        raise ApiError(400, "VALIDATION_ERROR", guardrail.message)

    result = runtime.invoke(
        guardrail.input_text, {"configurable": {"thread_id": session.id}}
    )
    if not result.success:
        raise ApiError(
            500,
            normalize_error_code(result.error_code, "UNEXPECTED_ERROR"),
            result.message,
        )

    metadata = {"error_code": result.error_code} if result.error_code else {}
    updated = conversation.replace_message(target.id, result.message, metadata)
    if updated is None:
        raise ApiError(500, "INTERNAL_ERROR", "Something went wrong. Please try again.")

    logger.info(
        "chat_regenerate",
        extra={
            "extra_fields": {
                "request_id": getattr(request.state, "request_id", None),
                "session_id": session.id,
                "message_id": target.id,
                "latency_ms": result.latency_ms,
            }
        },
    )
    return ChatResponse(
        session_id=session.id,
        message=ChatMessageResponse.model_validate(updated),
        tool_events=_tool_event_responses(result),
    )


def _stream_error_payload(code: str, message: str) -> dict[str, Any]:
    return StreamErrorEvent(
        error={"code": code, "message": message, "details": []}
    ).model_dump(mode="json")


@router.post("/chat", response_model=ChatResponse, responses=_ERROR_RESPONSES)
def chat(
    payload: ChatRequest,
    request: Request,
    conversation: ConversationDep,
    runtime: RuntimeDep,
) -> ChatResponse:
    """Run one guarded chat turn and persist it in the selected session."""
    user_input, requested_id = _validate_chat_request(payload)
    session = _resolve_session(conversation, requested_id)
    result = runtime.invoke(user_input, {"configurable": {"thread_id": session.id}})
    return _persist_and_build_response(
        conversation=conversation,
        session_id=session.id,
        user_input=user_input,
        result=result,
        request_id=getattr(request.state, "request_id", None),
    )


@router.post("/chat/stream", responses=_ERROR_RESPONSES)
def chat_stream(
    payload: ChatRequest,
    request: Request,
    conversation: ConversationDep,
    runtime: RuntimeDep,
) -> StreamingResponse:
    """Stream safe chat events as SSE with a terminal final/error event."""
    user_input, requested_id = _validate_chat_request(payload)
    session = _resolve_session(conversation, requested_id)

    def generate() -> Any:
        yield _sse(
            "session",
            StreamSessionEvent(session_id=session.id).model_dump(mode="json"),
        )

        event_queue: Queue[dict[str, Any] | None] = Queue()
        result_holder: dict[str, Any] = {}

        def on_event(event: Any) -> None:
            if event.event_type in _TOOL_EVENT_TYPES:
                event_queue.put(
                    {
                        "type": event.event_type,
                        "name": event.name,
                        "status": event.status,
                        "run_id": event.run_id,
                        "latency_ms": event.latency_ms,
                        "error_code": event.error_code,
                    }
                )

        def run_agent() -> None:
            try:
                result_holder["result"] = runtime.invoke_with_collector(
                    user_input,
                    {"configurable": {"thread_id": session.id}},
                    event_sink=on_event,
                )
            except Exception:
                result_holder["error"] = True
            finally:
                event_queue.put(None)

        worker = Thread(target=run_agent, daemon=True)
        worker.start()

        while True:
            try:
                item = event_queue.get(timeout=0.1)
            except Empty:
                continue
            if item is None:
                break
            yield _sse(
                str(item["type"]),
                StreamToolEvent.model_validate(item).model_dump(mode="json"),
            )

        worker.join(timeout=0.1)

        if result_holder.get("error"):
            yield _sse(
                "error",
                _stream_error_payload("INTERNAL_ERROR", "Something went wrong. Please try again."),
            )
            return

        result = result_holder.get("result")
        if result is None:
            yield _sse(
                "error",
                _stream_error_payload("INTERNAL_ERROR", "Something went wrong. Please try again."),
            )
            return

        metadata = {"error_code": result.error_code} if result.error_code else {}
        turns = conversation.record_turn(session.id, user_input, result.message, metadata)
        if len(turns) != 2:
            yield _sse(
                "error",
                _stream_error_payload("INTERNAL_ERROR", "Something went wrong. Please try again."),
            )
            return

        logger.info(
            "chat_stream_turn",
            extra={
                "extra_fields": {
                    "request_id": getattr(request.state, "request_id", None),
                    "session_id": session.id,
                    "success": result.success,
                    "error_code": result.error_code,
                    "latency_ms": result.latency_ms,
                }
            },
        )

        if not result.success:
            yield _sse(
                "error",
                _stream_error_payload(
                    normalize_error_code(result.error_code, "UNEXPECTED_ERROR"),
                    result.message,
                ),
            )
            return

        if result.message:
            yield _sse(
                "assistant_delta",
                StreamAssistantDeltaEvent(delta=result.message).model_dump(mode="json"),
            )

        yield _sse(
            "final",
            StreamFinalEvent(
                session_id=session.id,
                message=ChatMessageResponse.model_validate(turns[1]),
            ).model_dump(mode="json"),
        )

    return StreamingResponse(
        generate(),
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache",
            "Connection": "keep-alive",
            "X-Accel-Buffering": "no",
        },
    )
