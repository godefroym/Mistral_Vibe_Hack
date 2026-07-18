from __future__ import annotations

import contextlib
from datetime import UTC, datetime
import json
import os
from pathlib import Path
from typing import Any

MAX_TURNS = 200


def conversation_path(project_root: Path | None = None) -> Path:
    root = project_root or Path(os.environ.get("MNEME_PROJECT_ROOT", "") or Path.cwd())
    return root / ".vibe" / "mneme_conversation.jsonl"


def append_turn(
    role: str,
    content: str,
    *,
    memories: list[str] | None = None,
    source: str = "app",
    project_root: Path | None = None,
) -> None:
    """One shared transcript for the CLI and the web app."""
    with contextlib.suppress(OSError, TypeError, ValueError):
        path = conversation_path(project_root)
        path.parent.mkdir(parents=True, exist_ok=True)
        entry = {
            "ts": datetime.now(UTC).isoformat(),
            "role": role,
            "content": content,
            "memories": memories or [],
            "source": source,
        }
        with path.open("a", encoding="utf-8") as stream:
            stream.write(json.dumps(entry, ensure_ascii=False) + "\n")


def read_turns(project_root: Path | None = None) -> list[dict[str, Any]]:
    path = conversation_path(project_root)
    if not path.is_file():
        return []
    turns: list[dict[str, Any]] = []
    with contextlib.suppress(OSError):
        for line in path.read_text(encoding="utf-8").splitlines():
            with contextlib.suppress(json.JSONDecodeError):
                entry = json.loads(line)
                if isinstance(entry, dict):
                    turns.append(entry)
    return turns[-MAX_TURNS:]
