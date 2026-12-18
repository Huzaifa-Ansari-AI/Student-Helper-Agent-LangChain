"""Deterministic local backend for FE-013 browser E2E.

Runs the real FastAPI app with an injected stub agent/runtime and an isolated
SQLite database. No provider calls, no secrets, no external network.
"""
from __future__ import annotations

import argparse
import tempfile
from pathlib import Path
from types import SimpleNamespace
from typing import Any
from uuid import uuid4

import uvicorn
from fastapi import APIRouter

# Ensure repo root is importable when launched from frontend/.
REPO_ROOT = Path(__file__).resolve().parents[3]
import sys

if str(REPO_ROOT) not in sys.path:
    sys.path.insert(0, str(REPO_ROOT))

from agent import AgentRuntime  # noqa: E402
from agent.events import AgentEventCollector  # noqa: E402
from api.app import create_app  # noqa: E402
from config.settings import Settings  # noqa: E402
from persistence import Database, SQLiteCheckpointer  # noqa: E402
from services import ConversationService  # noqa: E402


class StubAgent:
    def __init__(self) -> None:
        self.fail_next_invoke = False

    def invoke(self, payload: dict[str, Any], config: dict[str, Any] | None = None) -> dict[str, Any]:
        message = _extract_user_message(payload)
        if self.fail_next_invoke:
            self.fail_next_invoke = False
            raise RuntimeError("simulated backend failure")
        collector = next(
            (item for item in (config or {}).get("callbacks", []) if isinstance(item, AgentEventCollector)),
            None,
        )
        run_id = uuid4()
        if collector is not None:
            collector.on_tool_start({"name": "get_course_schedule"}, "", run_id=run_id)
            collector.on_tool_end({"success": True}, run_id=run_id)
        return {"messages": [SimpleNamespace(content=_answer_for(message))]}


def _extract_user_message(payload: Any) -> str:
    if isinstance(payload, dict):
        messages = payload.get("messages")
        if isinstance(messages, list):
            for item in reversed(messages):
                content = getattr(item, "content", None)
                if isinstance(content, str):
                    return content
                if isinstance(item, dict) and isinstance(item.get("content"), str):
                    return item["content"]
    return ""


def _answer_for(text: str) -> str:
    if "second session" in text.lower():
        return "Second session answer."
    return "Schedule found at 7 PM."


def build_test_app(frontend_origin: str, db_path: Path):
    settings = Settings(
        api_key="test-key-value",
        database_path=db_path,
        frontend_origin=frontend_origin,
        max_context_messages=20,
    )
    database = Database(settings.database_path)
    checkpointer = SQLiteCheckpointer(database)
    conversation = ConversationService.from_database(
        database,
        checkpointer=checkpointer,
        max_context_messages=settings.max_context_messages,
    )
    stub = StubAgent()
    runtime = AgentRuntime(stub, settings)
    app = create_app(settings, runtime=runtime, conversation=conversation, checkpointer=checkpointer)

    control = APIRouter()

    @control.post("/__control/fail-next-stream")
    def fail_next_stream() -> dict[str, bool]:
        stub.fail_next_invoke = True
        return {"ok": True}

    @control.get("/__control/health")
    def control_health() -> dict[str, bool]:
        return {"ok": True}

    app.include_router(control)
    return app


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--host", default="127.0.0.1")
    parser.add_argument("--port", type=int, default=8000)
    parser.add_argument("--frontend-origin", default="http://127.0.0.1:3100")
    parser.add_argument("--db-path", default="")
    args = parser.parse_args()

    if args.db_path:
        db_path = Path(args.db_path)
        db_path.parent.mkdir(parents=True, exist_ok=True)
    else:
        tmp = Path(tempfile.mkdtemp(prefix="student-helper-e2e-"))
        db_path = tmp / "e2e.db"

    app = build_test_app(args.frontend_origin, db_path)
    uvicorn.run(app, host=args.host, port=args.port, log_level="warning")


if __name__ == "__main__":
    main()
