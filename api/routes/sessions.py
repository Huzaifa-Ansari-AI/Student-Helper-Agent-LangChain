"""Conversation session and message endpoints."""

from __future__ import annotations

from fastapi import APIRouter, status

from persistence.chat_repositories import ChatRepositoryError, validate_session_id
from services import ConversationService

from ..deps import ConversationDep
from ..errors import ApiError
from ..schemas import (
    ChatMessageResponse,
    DeleteSessionResponse,
    ErrorResponse,
    SessionCreateRequest,
    SessionResponse,
)

router = APIRouter(prefix="/sessions", tags=["sessions"])

_ERROR_RESPONSES = {
    400: {"model": ErrorResponse},
    404: {"model": ErrorResponse},
}


def _session_id(value: str) -> str:
    """Validate a path session id without exposing raw input."""
    try:
        return validate_session_id(value)
    except ChatRepositoryError as error:
        raise ApiError(400, "VALIDATION_ERROR", "Session id is invalid.") from error


@router.post(
    "",
    response_model=SessionResponse,
    status_code=status.HTTP_201_CREATED,
    responses=_ERROR_RESPONSES,
)
def create_session(
    conversation: ConversationDep,
    payload: SessionCreateRequest | None = None,
) -> SessionResponse:
    """Create a new persisted conversation session."""
    title = payload.title if payload is not None else None
    session = conversation.create_session(title)
    return SessionResponse.model_validate(session)


@router.get("", response_model=list[SessionResponse], responses=_ERROR_RESPONSES)
def list_sessions(conversation: ConversationDep) -> list[SessionResponse]:
    """List sessions ordered by most recent activity."""
    return [SessionResponse.model_validate(item) for item in conversation.list_sessions()]


@router.get(
    "/{session_id}", response_model=SessionResponse, responses=_ERROR_RESPONSES
)
def get_session(
    session_id: str,
    conversation: ConversationDep,
) -> SessionResponse:
    """Return metadata for one session."""
    session = conversation.get_session(_session_id(session_id))
    if session is None:
        raise ApiError(404, "NOT_FOUND", "Session not found.")
    return SessionResponse.model_validate(session)


@router.get(
    "/{session_id}/messages",
    response_model=list[ChatMessageResponse],
    responses=_ERROR_RESPONSES,
)
def list_messages(
    session_id: str,
    conversation: ConversationDep,
) -> list[ChatMessageResponse]:
    """Return the full persisted history for one session."""
    identifier = _session_id(session_id)
    if conversation.get_session(identifier) is None:
        raise ApiError(404, "NOT_FOUND", "Session not found.")
    return [
        ChatMessageResponse.model_validate(item)
        for item in conversation.get_messages(identifier)
    ]


@router.delete(
    "/{session_id}",
    response_model=DeleteSessionResponse,
    responses=_ERROR_RESPONSES,
)
def delete_session(
    session_id: str,
    conversation: ConversationDep,
) -> DeleteSessionResponse:
    """Delete one session, its messages, and its checkpointer state."""
    if not conversation.delete_session(_session_id(session_id)):
        raise ApiError(404, "NOT_FOUND", "Session not found.")
    return DeleteSessionResponse(deleted=True)
