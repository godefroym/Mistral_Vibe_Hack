from __future__ import annotations

from pathlib import Path

import pytest

from tests.conftest import build_test_agent_loop, build_test_vibe_config
from tests.mock.utils import mock_llm_chunk
from tests.stubs.fake_backend import FakeBackend
from vibe.core.agent_loop import AgentLoop
from vibe.core.config import SessionLoggingConfig
from vibe.core.memory import MemorySuggestion
from vibe.core.tools.builtins.ask_user_question import (
    Answer,
    AskUserQuestionArgs,
    AskUserQuestionResult,
)
from vibe.core.types import BaseEvent, Role


async def _act(agent_loop: AgentLoop, prompt: str) -> list[BaseEvent]:
    return [event async for event in agent_loop.act(prompt)]


@pytest.mark.asyncio
async def test_session_memory_is_injected_only_on_first_user_turn(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    calls: list[str] = []
    questions: list[AskUserQuestionArgs] = []

    def load_suggestions(*args, **kwargs) -> list[MemorySuggestion]:
        calls.append(kwargs["prompt"])
        return [
            MemorySuggestion(
                label="Python",
                description="Usual preference",
                category="language",
                confidence=0.9,
                evidence_count=2,
            ),
            MemorySuggestion(
                label="Blue color palette",
                description="Usual preference",
                category="color",
                confidence=0.8,
                evidence_count=1,
            ),
        ]

    monkeypatch.setattr(
        "vibe.core.agent_loop._loop.load_first_turn_memory_suggestions",
        load_suggestions,
    )
    config = build_test_vibe_config(
        experimental_session_memory=True,
        enabled_tools=["ask_user_question"],
        session_logging=SessionLoggingConfig(
            save_dir=str(tmp_path / "sessions"), enabled=True
        ),
    )
    agent_loop = build_test_agent_loop(
        config=config,
        backend=FakeBackend([
            [mock_llm_chunk(content="First response")],
            [mock_llm_chunk(content="Second response")],
        ]),
    )

    async def answer_memory(args) -> AskUserQuestionResult:
        assert isinstance(args, AskUserQuestionArgs)
        questions.append(args)
        return AskUserQuestionResult(
            answers=[
                Answer(
                    question=args.questions[0].question,
                    answer="Python, fond rouge pour les pompiers",
                    is_other=True,
                )
            ],
            cancelled=False,
        )

    agent_loop.set_user_input_callback(answer_memory)

    await _act(agent_loop, "First prompt")
    await _act(agent_loop, "Second prompt")

    injected = [
        message
        for message in agent_loop.messages
        if message.role == Role.user and message.injected
    ]
    assert calls == ["First prompt"]
    assert len(questions) == 1
    assert questions[0].questions[0].multi_select is True
    assert [option.label for option in questions[0].questions[0].options] == [
        "Python",
        "Blue color palette",
        "None of these suggestions",
    ]
    assert len(injected) == 1
    assert '"selected": ["Python"]' in (injected[0].content or "")
    assert '"rejected": ["Blue color palette"]' in (injected[0].content or "")
    assert "fond rouge" in (injected[0].content or "")
