"""FastAPI dependency providers backed by application state."""

from __future__ import annotations

from typing import Annotated

from fastapi import Depends, Request

from agent import AgentRuntime
from config.settings import Settings
from services import ConversationService


def get_settings(request: Request) -> Settings:
    """Return the settings used to build the application."""
    return request.app.state.settings


def get_conversation(request: Request) -> ConversationService:
    """Return the shared conversation service."""
    return request.app.state.conversation


def get_runtime(request: Request) -> AgentRuntime:
    """Return the shared bounded agent runtime."""
    return request.app.state.runtime


SettingsDep = Annotated[Settings, Depends(get_settings)]
ConversationDep = Annotated[ConversationService, Depends(get_conversation)]
RuntimeDep = Annotated[AgentRuntime, Depends(get_runtime)]
