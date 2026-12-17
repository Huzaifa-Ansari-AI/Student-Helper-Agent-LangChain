"""Explicit Pydantic request and response contracts for the API."""

from __future__ import annotations

from datetime import datetime
from typing import Any, Literal

from pydantic import BaseModel, ConfigDict, Field

from domain import ChatRole

MAX_SESSION_TITLE_LENGTH = 200
MAX_CHAT_MESSAGE_LENGTH = 2_000


class HealthResponse(BaseModel):
    """Liveness response for readiness checks."""

    status: Literal["ok"]
    service: str = "student-helper-agent"


class SessionCreateRequest(BaseModel):
    """Optional metadata supplied when creating a conversation session."""

    title: str | None = Field(default=None, max_length=MAX_SESSION_TITLE_LENGTH)


class SessionResponse(BaseModel):
    """Session metadata returned by the API."""

    model_config = ConfigDict(from_attributes=True)

    id: str
    title: str
    created_at: datetime
    updated_at: datetime
    last_message_preview: str | None = None


class ChatMessageResponse(BaseModel):
    """A persisted chat message safe for client rendering."""

    model_config = ConfigDict(from_attributes=True)

    id: str
    session_id: str
    role: ChatRole
    content: str
    created_at: datetime
    metadata: dict[str, Any] = Field(default_factory=dict)


class ToolEventResponse(BaseModel):
    """Non-sensitive tool status event for UI rendering."""

    model_config = ConfigDict(from_attributes=True)

    event_type: str
    name: str
    status: str
    run_id: str | None = None
    latency_ms: float | None = None
    error_code: str | None = None


class ChatRequest(BaseModel):
    """Non-streaming chat request; a new session is created when omitted."""

    session_id: str | None = Field(default=None, min_length=1, max_length=128)
    message: str = Field(min_length=1, max_length=MAX_CHAT_MESSAGE_LENGTH)


class ChatRegenerateRequest(BaseModel):
    """Regenerate an assistant message in place within an existing session."""

    session_id: str = Field(min_length=1, max_length=128)
    message_id: str | None = Field(default=None, min_length=1, max_length=128)


class ChatResponse(BaseModel):
    """Assistant reply, session context, and safe tool events."""

    session_id: str
    message: ChatMessageResponse
    tool_events: list[ToolEventResponse] = Field(default_factory=list)


class StreamSessionEvent(BaseModel):
    """First SSE event: identifies the session used for this turn."""

    type: Literal["session"] = "session"
    session_id: str


class StreamAssistantDeltaEvent(BaseModel):
    """Incremental assistant text chunk."""

    type: Literal["assistant_delta"] = "assistant_delta"
    delta: str


class StreamToolEvent(BaseModel):
    """Safe tool lifecycle event for UI status rendering."""

    type: Literal["tool_start", "tool_end", "tool_error"]
    name: str
    status: str
    run_id: str | None = None
    latency_ms: float | None = None
    error_code: str | None = None


class StreamFinalEvent(BaseModel):
    """Terminal success event containing the persisted assistant message."""

    type: Literal["final"] = "final"
    session_id: str
    message: ChatMessageResponse


class StreamErrorEvent(BaseModel):
    """Terminal error event; stream closes after this."""

    type: Literal["error"] = "error"
    error: ErrorBody


class StudyPlanGenerateRequest(BaseModel):
    """Request to generate a structured study plan."""

    topics: list[str] = Field(min_length=1, max_length=50)
    hours_per_topic: float | None = Field(default=None, gt=0, allow_inf_nan=False)
    available_hours: float | None = Field(default=None, gt=0, allow_inf_nan=False)
    tip: str | None = Field(default=None, max_length=2_000)




class DeleteSessionResponse(BaseModel):
    """Confirmation that a session was removed."""

    deleted: bool


class ErrorDetail(BaseModel):
    """Safe validation detail; user input values are never included."""

    location: str = "request"
    code: str = "invalid"


class ErrorBody(BaseModel):
    """Standard error envelope body."""

    code: str
    message: str
    details: list[ErrorDetail] = Field(default_factory=list)


class ErrorResponse(BaseModel):
    """Standard error envelope returned by all API failures."""

    error: ErrorBody
