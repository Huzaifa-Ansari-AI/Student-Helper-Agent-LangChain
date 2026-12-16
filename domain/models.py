"""Typed Pydantic models shared by tools, services, API, and persistence."""

from __future__ import annotations

from datetime import datetime, timezone
from enum import Enum
from typing import Any, Generic, TypeVar

from pydantic import BaseModel, Field, constr

MAX_TEXT_LENGTH = 2_000
MAX_ID_LENGTH = 128
MAX_TITLE_LENGTH = 200
MAX_TOPICS = 50
MAX_LIST_ITEMS = 20

T = TypeVar("T")

Identifier = constr(min_length=1, max_length=MAX_ID_LENGTH)
TitleText = constr(min_length=1, max_length=MAX_TITLE_LENGTH)
ShortText = constr(min_length=1, max_length=100)
LongText = constr(min_length=1, max_length=MAX_TEXT_LENGTH)
TopicName = constr(min_length=1, max_length=MAX_TITLE_LENGTH)


def _utc_now() -> datetime:
    """Return the current UTC timestamp."""
    return datetime.now(tz=timezone.utc)


class ToolResult(BaseModel, Generic[T]):
    """Base result contract for deterministic tool operations."""

    success: bool
    message: LongText
    data: T | None = None
    error_code: ShortText | None = None


class CourseSchedule(BaseModel):
    """Course identity and weekly class timing."""

    id: Identifier
    course_name: TitleText
    aliases: list[ShortText] = Field(default_factory=list, max_length=MAX_LIST_ITEMS)
    days: ShortText | list[ShortText]
    time: ShortText
    location: TitleText | None = None
    notes: LongText | None = None


class CourseScheduleResult(ToolResult[CourseSchedule]):
    """Result of a course schedule lookup."""


class CourseListResult(ToolResult[list[CourseSchedule]]):
    """Result of listing or searching courses."""


class GlossaryTerm(BaseModel):
    """A beginner-friendly glossary entry."""

    id: Identifier
    term: TitleText
    aliases: list[ShortText] = Field(default_factory=list, max_length=MAX_LIST_ITEMS)
    definition: LongText
    category: ShortText | None = None
    example: LongText | None = None
    related_terms: list[ShortText] = Field(
        default_factory=list, max_length=MAX_LIST_ITEMS
    )


class GlossaryTermResult(ToolResult[GlossaryTerm]):
    """Result of a glossary term lookup."""


class GlossaryListResult(ToolResult[list[GlossaryTerm]]):
    """Result of listing or searching glossary terms."""


class StudyTopicBreakdown(BaseModel):
    """Optional per-topic study allocation."""

    topic: TopicName
    hours: float = Field(gt=0, allow_inf_nan=False)


class StudyPlan(BaseModel):
    """Validated structured study plan."""

    topics: list[TopicName] = Field(min_length=1, max_length=MAX_TOPICS)
    hours_per_topic: float = Field(gt=0, allow_inf_nan=False)
    total_hours: float = Field(gt=0, allow_inf_nan=False)
    tip: LongText
    breakdown: list[StudyTopicBreakdown] | None = Field(
        default=None, max_length=MAX_TOPICS
    )
    generated_at: datetime | None = None


class StudyHoursResult(ToolResult[dict[str, Any]]):
    """Result of a study-hours calculation."""


class StudyPlanResult(ToolResult[StudyPlan]):
    """Result of a validated study-plan generation."""


class ChatRole(str, Enum):
    """Message author roles."""

    USER = "user"
    ASSISTANT = "assistant"
    SYSTEM = "system"
    TOOL = "tool"


class ChatMessage(BaseModel):
    """A persisted conversation message."""

    id: Identifier
    session_id: Identifier
    role: ChatRole
    content: LongText
    created_at: datetime = Field(default_factory=_utc_now)
    metadata: dict[str, Any] = Field(default_factory=dict)


class ChatSession(BaseModel):
    """Conversation metadata for a single session."""

    id: Identifier
    title: TitleText
    created_at: datetime = Field(default_factory=_utc_now)
    updated_at: datetime = Field(default_factory=_utc_now)
    last_message_preview: LongText | None = None


class ThemePreference(str, Enum):
    """Supported appearance modes."""

    LIGHT = "light"
    DARK = "dark"
    SYSTEM = "system"


class UserPreferences(BaseModel):
    """Non-sensitive user preferences."""

    theme: ThemePreference = ThemePreference.SYSTEM
    default_hours_per_topic: float | None = Field(
        default=None, gt=0, allow_inf_nan=False
    )
    show_tool_status: bool = True
