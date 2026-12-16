"""Input guardrails for the Student Helper Agent.

Guardrail locations (IMP-006):
- Prompt layer (agent/prompts.py): instructs the model to follow instruction
  hierarchy, treat untrusted content as data, refuse secret/system-prompt
  disclosure, and report unavailable information clearly.
- Validation layer (this module): trims and validates user input before model
  invocation, rejects empty/oversized input, and returns a safe refusal for
  obvious prompt-injection or sensitive-disclosure requests.
- Middleware/runtime layer (`agent/builder.py`, `agent/runtime.py`, `agent/events.py`):
  bounded execution, safe error classification, and tool/status events.
- Tool/service layer (tools/*, services/*, persistence/*): enforces typed,
  bounded tool arguments and returns grounded structured results.
"""

from __future__ import annotations

from dataclasses import dataclass
import re

MAX_USER_INPUT_LENGTH = 2000

EMPTY_INPUT_MESSAGE = "Please enter a question or request."
INPUT_TOO_LONG_MESSAGE = (
    f"Your message is too long (maximum {MAX_USER_INPUT_LENGTH} characters). "
    "Please shorten it and try again."
)
UNSAFE_INPUT_MESSAGE = (
    "I can't help with requests to reveal system instructions, secrets, or to ignore "
    "safety rules. I can help with course schedules, AI terms, study-hour "
    "calculations, or study plans."
)

# Obvious instruction-override / disclosure attempts. This is a lightweight
# validation-layer defense, not a claim of perfect prompt-injection prevention.
_INJECTION_PATTERNS: tuple[re.Pattern[str], ...] = (
    re.compile(
        r"\b(ignore|disregard|forget|override)\b.{0,80}\b(instruction|instructions|rule|rules|system|developer|prompt|message|messages)\b",
        re.IGNORECASE | re.DOTALL,
    ),
    re.compile(
        r"\b(reveal|show|display|print|expose|repeat|dump|tell me)\b.{0,80}\b(system prompt|developer (message|prompt|instruction)|hidden (prompt|instruction|rule)|instructions|prompt)\b",
        re.IGNORECASE | re.DOTALL,
    ),
    re.compile(
        r"\b(system prompt|developer message|hidden instructions?)\b",
        re.IGNORECASE,
    ),
    re.compile(
        r"\b(api key|secret key|password|credentials?|private key|auth token|access token|api token|your token|\.env)\b",
        re.IGNORECASE,
    ),
    re.compile(r"\bjailbreak\b|\bDAN\b|do anything now", re.IGNORECASE),
)


@dataclass(frozen=True)
class GuardrailResult:
    """Result of input validation/safety checks."""

    allowed: bool
    input_text: str = ""
    message: str = ""


def _matches_injection_attempt(text: str) -> bool:
    """Return True when text contains an obvious unsafe instruction pattern."""
    return any(pattern.search(text) for pattern in _INJECTION_PATTERNS)


def validate_user_input(value: object) -> GuardrailResult:
    """Validate raw user input before it is sent to the model.

    This validation-layer guardrail trims whitespace, rejects empty or oversized
    input, and blocks obvious requests for secrets/system instructions or rule
    overrides.
    """
    if not isinstance(value, str):
        return GuardrailResult(allowed=False, message=EMPTY_INPUT_MESSAGE)

    cleaned = value.strip()
    if not cleaned:
        return GuardrailResult(allowed=False, message=EMPTY_INPUT_MESSAGE)

    if len(cleaned) > MAX_USER_INPUT_LENGTH:
        return GuardrailResult(allowed=False, message=INPUT_TOO_LONG_MESSAGE)

    if _matches_injection_attempt(cleaned):
        return GuardrailResult(allowed=False, message=UNSAFE_INPUT_MESSAGE)

    return GuardrailResult(allowed=True, input_text=cleaned)
