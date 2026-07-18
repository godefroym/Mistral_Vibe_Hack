from __future__ import annotations

import json
from pathlib import Path

from vibe.core.config import SessionLoggingConfig
from vibe.core.memory import (
    KnowledgeGraph,
    KnowledgeGraphService,
    KnowledgeNode,
    KnowledgeNodeType,
    KnowledgeRelation,
    write_project_memory_graph,
)
from vibe.core.memory._visualization import render_knowledge_graph_html
from vibe.core.types import FunctionCall, LLMMessage, Role, ToolCall


def _write_session(
    save_dir: Path,
    *,
    session_id: str,
    project: Path,
    messages: list[LLMMessage],
    end_time: str,
) -> None:
    session_dir = save_dir / f"session_20260101_120000_{session_id[:8]}"
    session_dir.mkdir(parents=True)
    serialized = "\n".join(
        message.model_dump_json(exclude_none=True) for message in messages
    )
    (session_dir / "messages.jsonl").write_text(serialized + "\n", encoding="utf-8")
    metadata = {
        "session_id": session_id,
        "start_time": "2026-01-01T12:00:00+00:00",
        "end_time": end_time,
        "total_messages": len(messages),
        "username": "Ada",
        "environment": {"working_directory": str(project)},
        "git_commit": None,
        "git_branch": None,
    }
    (session_dir / "meta.json").write_text(json.dumps(metadata), encoding="utf-8")


def _service(tmp_path: Path) -> tuple[KnowledgeGraphService, Path]:
    save_dir = tmp_path / "sessions"
    project = tmp_path / "project"
    save_dir.mkdir()
    project.mkdir()
    config = SessionLoggingConfig(save_dir=str(save_dir), enabled=True)
    return KnowledgeGraphService(config), project


def test_refresh_extracts_preferences_tools_and_failures(tmp_path: Path) -> None:
    service, project = _service(tmp_path)
    messages = [
        LLMMessage(
            role=Role.user,
            content=(
                "Je préfère Python et j'aime les Google APIs. "
                "J'aime avoir du bleu dans mes sites."
            ),
        ),
        LLMMessage(
            role=Role.assistant,
            content="Je lance les tests.",
            tool_calls=[
                ToolCall(
                    id="call-1",
                    index=0,
                    function=FunctionCall(name="bash", arguments="{}"),
                )
            ],
        ),
        LLMMessage(
            role=Role.tool,
            name="bash",
            tool_call_id="call-1",
            content="<tool_error>bash failed: permission denied</tool_error>",
        ),
    ]
    _write_session(
        Path(service.session_config.save_dir),
        session_id="11111111-1111-1111-1111-111111111111",
        project=project,
        messages=messages,
        end_time="2026-01-01T12:05:00+00:00",
    )

    graph = service.refresh()

    labels = {node.label for node in graph.nodes}
    relations = {edge.relation for edge in graph.edges}
    assert {"Python", "Google APIs", "Blue color palette", "bash"} <= labels
    assert KnowledgeRelation.PREFERS in relations
    assert KnowledgeRelation.USED_TOOL in relations
    assert KnowledgeRelation.FAILED_WITH in relations
    assert service.graph_path.is_file()

    summary = service.render_summary(graph, current_project=project)
    assert "Python" in summary
    assert "bash" in summary
    assert "Tools that failed" in summary


def test_write_project_memory_graph_creates_interactive_html(tmp_path: Path) -> None:
    service, project = _service(tmp_path)
    _write_session(
        Path(service.session_config.save_dir),
        session_id="abababab-abab-abab-abab-abababababab",
        project=project,
        messages=[
            LLMMessage(role=Role.user, content="Pour ce projet, utilise Python.")
        ],
        end_time="2026-01-01T12:05:00+00:00",
    )

    graph_path = write_project_memory_graph(
        service.session_config, current_project=project
    )

    assert graph_path.name == "knowledge_graph.html"
    html = graph_path.read_text(encoding="utf-8")
    assert "Session memory graph" in html
    assert "Python" in html
    assert "d3@7.9.0" in html


def test_graph_html_escapes_embedded_script_content() -> None:
    graph = KnowledgeGraph(
        nodes=[
            KnowledgeNode(
                id="tool:unsafe",
                type=KnowledgeNodeType.TOOL,
                label="</script><script>alert(1)</script>",
                category="tool",
            )
        ]
    )

    html = render_knowledge_graph_html(graph, current_project_id="project:test")

    assert '"label":"</script>' not in html
    assert r"\u003c/script\u003e" in html


def test_suggestions_include_relevant_global_preferences(tmp_path: Path) -> None:
    service, project = _service(tmp_path)
    _write_session(
        Path(service.session_config.save_dir),
        session_id="22222222-2222-2222-2222-222222222222",
        project=project,
        messages=[
            LLMMessage(
                role=Role.user,
                content=(
                    "Je préfère Python, j'aime les Google APIs et j'aime le bleu."
                ),
            )
        ],
        end_time="2026-01-02T12:05:00+00:00",
    )

    graph = service.refresh()
    suggestions = service.suggestions(
        graph, prompt="Construis un site pour les pompiers", current_project=project
    )

    assert {item.label for item in suggestions} == {
        "Python",
        "Google APIs",
        "Blue color palette",
    }


def test_project_avoidance_suppresses_suggestion(tmp_path: Path) -> None:
    service, project = _service(tmp_path)
    _write_session(
        Path(service.session_config.save_dir),
        session_id="33333333-3333-3333-3333-333333333333",
        project=project,
        messages=[
            LLMMessage(
                role=Role.user,
                content="Je préfère Python mais pas de bleu pour ce projet.",
            )
        ],
        end_time="2026-01-03T12:05:00+00:00",
    )

    graph = service.refresh()
    suggestions = service.suggestions(
        graph, prompt="Continue le site", current_project=project
    )

    assert "Python" in {item.label for item in suggestions}
    assert "Blue color palette" not in {item.label for item in suggestions}


def test_checklist_custom_answer_becomes_project_preference(tmp_path: Path) -> None:
    service, project = _service(tmp_path)
    _write_session(
        Path(service.session_config.save_dir),
        session_id="44444444-4444-4444-4444-444444444444",
        project=project,
        messages=[
            LLMMessage(
                role=Role.assistant,
                tool_calls=[
                    ToolCall(
                        id="question-1",
                        index=0,
                        function=FunctionCall(name="ask_user_question", arguments="{}"),
                    )
                ],
            ),
            LLMMessage(
                role=Role.tool,
                name="ask_user_question",
                tool_call_id="question-1",
                content=(
                    "answers: [{'question': 'Preferences?', "
                    "'answer': 'Non, fond rouge pour les pompiers', "
                    "'is_other': True}]\ncancelled: False"
                ),
            ),
        ],
        end_time="2026-01-04T12:05:00+00:00",
    )

    graph = service.refresh()
    suggestions = service.suggestions(
        graph, prompt="Continue le site", current_project=project
    )

    assert "Red color palette" in {item.label for item in suggestions}


def test_confirmed_memory_records_selected_rejected_and_custom_answer(
    tmp_path: Path,
) -> None:
    service, project = _service(tmp_path)
    decision = json.dumps({
        "selected": ["Python"],
        "rejected": ["Blue color palette"],
        "answer": "Python, fond rouge pour les pompiers",
    })
    _write_session(
        Path(service.session_config.save_dir),
        session_id="55555555-5555-5555-5555-555555555555",
        project=project,
        messages=[
            LLMMessage(
                role=Role.user,
                content=(
                    f"<confirmed_session_memory>\n{decision}\n"
                    "Use selected preferences.\n</confirmed_session_memory>"
                ),
                injected=True,
            )
        ],
        end_time="2026-01-05T12:05:00+00:00",
    )

    graph = service.refresh()
    suggestions = service.suggestions(
        graph, prompt="Continue le site", current_project=project
    )
    labels = {item.label for item in suggestions}

    assert "Python" in labels
    assert "Red color palette" in labels
    assert "Blue color palette" not in labels
    summary = service.render_summary(graph, current_project=project)
    assert "Rejected preferences" in summary
    assert "Blue color palette" in summary
