from __future__ import annotations

from pathlib import Path

import pytest

from tests.conftest import build_test_vibe_config
from vibe.core.agents import AgentManager
from vibe.core.config import SessionLoggingConfig
from vibe.core.config.orchestrator_legacy import LegacyConfigOrchestrator
from vibe.core.memory import MemoryRecallResult
from vibe.core.tools.base import InvokeContext
from vibe.core.tools.builtins.recall_memory import (
    RecallMemory,
    RecallMemoryArgs,
    RecallMemoryConfig,
)


def test_recall_memory_is_available_only_when_session_memory_is_enabled(
    tmp_path: Path,
) -> None:
    disabled = build_test_vibe_config(
        experimental_session_memory=False,
        session_logging=SessionLoggingConfig(save_dir=str(tmp_path), enabled=True),
    )
    enabled = build_test_vibe_config(
        experimental_session_memory=True,
        session_logging=SessionLoggingConfig(save_dir=str(tmp_path), enabled=True),
    )

    assert RecallMemory.is_available(disabled) is False
    assert RecallMemory.is_available(enabled) is True


@pytest.mark.asyncio
async def test_recall_memory_uses_active_config_and_session_id(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    config = build_test_vibe_config(
        experimental_session_memory=True,
        session_logging=SessionLoggingConfig(save_dir=str(tmp_path), enabled=True),
    )
    captured: dict[str, object] = {}
    expected = MemoryRecallResult(
        query="auth decision",
        backend="local",
        current_project=str(Path.cwd()),
        project_only=True,
        memories=[],
    )

    def fake_recall(*args, **kwargs) -> MemoryRecallResult:
        captured.update(kwargs)
        return expected

    monkeypatch.setattr(
        "vibe.core.tools.builtins.recall_memory.recall_session_memory", fake_recall
    )
    tool = RecallMemory.from_config(lambda: RecallMemoryConfig())
    context = InvokeContext(
        tool_call_id="call-1",
        agent_manager=AgentManager(LegacyConfigOrchestrator(config)),
        session_id="current-session",
    )

    results = [
        result
        async for result in tool.run(RecallMemoryArgs(query="auth decision"), context)
    ]

    assert results == [expected]
    assert captured["query"] == "auth decision"
    assert captured["project_only"] is True
    assert captured["exclude_session_id"] == "current-session"
    assert captured["neo4j_config"] == config.session_memory_neo4j
