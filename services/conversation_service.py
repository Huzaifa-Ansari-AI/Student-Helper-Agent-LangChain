"""Session and message operations shared by the CLI and future API layer."""

from __future__ import annotations

from dataclasses import dataclass
from typing import Any

from config.settings import DEFAULT_MAX_CONTEXT_MESSAGES
from domain import ChatMessage, ChatRole, ChatSession
from persistence.chat_repositories import (
    ChatMessageRepository,
    ChatSessionRepository,
    validate_session_id,
)
from persistence.database import Database


@dataclass(frozen=True)
class ConversationService:
    """Coordinate session CRUD, message persistence, and history scoping."""

    sessions: ChatSessionRepository
    messages: ChatMessageRepository
    checkpointer: Any | None = None
    max_context_messages: int = DEFAULT_MAX_CONTEXT_MESSAGES

    @classmethod
    def from_database(
        cls,
        database: Database,
        *,
        checkpointer: Any | None = None,
        max_context_messages: int = DEFAULT_MAX_CONTEXT_MESSAGES,
    ) -> ConversationService:
        """Build the service from an initialized SQLite database."""
        if max_context_messages <= 0:
            raise ValueError("max_context_messages must be positive")
        return cls(
            sessions=ChatSessionRepository(database),
            messages=ChatMessageRepository(database),
            checkpointer=checkpointer,
            max_context_messages=max_context_messages,
        )

    def create_session(self, title: object = None) -> ChatSession:
        """Create a new uniquely identified conversation."""
        return self.sessions.create(title)

    def get_or_create_session(
        self, session_id: object, title: object = None
    ) -> ChatSession:
        """Return an existing session or create one with the requested id."""
        return self.sessions.get_or_create(session_id, title)

    def get_session(self, session_id: object) -> ChatSession | None:
        """Return session metadata for one session."""
        return self.sessions.get(session_id)

    def list_sessions(self) -> tuple[ChatSession, ...]:
        """List sessions by most recent activity."""
        return self.sessions.list_all()

    def get_messages(self, session_id: object) -> tuple[ChatMessage, ...]:
        """Load the complete persisted history for one session."""
        return self.messages.list_for_session(session_id)

    def get_message(self, message_id: object) -> ChatMessage | None:
        """Load one persisted message by id."""
        return self.messages.get(message_id)

    def replace_message(
        self,
        message_id: object,
        content: object,
        metadata: object = None,
    ) -> ChatMessage | None:
        """Replace one persisted message's content without duplicating history."""
        return self.messages.update_content(message_id, content, metadata)

    def get_recent_messages(self, session_id: object) -> tuple[ChatMessage, ...]:
        """Load the most recent messages allowed by the context cap."""
        recent = self.messages.list_for_session(
            session_id, limit=self.max_context_messages, newest_first=True
        )
        return tuple(reversed(recent))

    def delete_session(self, session_id: object) -> bool:
        """Delete a session, its messages, and its checkpointer state."""
        identifier = validate_session_id(session_id)
        deleted = self.sessions.delete(identifier)
        if deleted and self.checkpointer is not None:
            self.checkpointer.delete_thread(identifier)
        return deleted

    def record_turn(
        self,
        session_id: object,
        user_input: object,
        assistant_response: object,
        metadata: object = None,
    ) -> tuple[ChatMessage, ...]:
        """Persist one user message and one assistant message."""
        identifier = validate_session_id(session_id)
        user_message = self.messages.add(
            identifier, ChatRole.USER, user_input, metadata
        )
        if user_message is None:
            return ()
        safe_metadata = metadata if isinstance(metadata, dict) else {}
        assistant_message = self.messages.add(
            identifier, ChatRole.ASSISTANT, assistant_response, safe_metadata
        )
        if assistant_message is None:
            return (user_message,)
        return (user_message, assistant_message)
