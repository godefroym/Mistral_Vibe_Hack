from __future__ import annotations

import os

from mneme.config import is_disabled

MIN_TOPIC_CHARS = 15
from vibe.core.config import Neo4jMemoryConfig
from vibe.core.memory.models import KnowledgeGraph


def _dataset() -> str:
    return os.environ.get("MNEME_NEO4J_DATASET", "vibe")


def _config() -> Neo4jMemoryConfig:
    return Neo4jMemoryConfig(
        enabled=True,
        uri=os.environ.get("MNEME_NEO4J_URI", "bolt://localhost:7687"),
        username=os.environ.get("MNEME_NEO4J_USER", "neo4j"),
        password_env_var=os.environ.get("MNEME_NEO4J_PASSWORD_ENV", ""),
        database=os.environ.get("MNEME_NEO4J_DATABASE", "neo4j"),
    )


def shared_graph() -> KnowledgeGraph | None:
    """The same Neo4j graph the web app shows, or None if unreachable/disabled."""
    if is_disabled():
        return None
    try:
        from vibe.core.memory._neo4j import Neo4jKnowledgeGraphStore

        graph = Neo4jKnowledgeGraphStore(_config()).load(dataset=_dataset())
        return graph if graph and graph.nodes else None
    except Exception:
        return None


def _concept_id(label: str) -> str:
    return f"concept:{label.lower().replace(' ', '-')}"


def record_picks(prompt: str, labels: list[str]) -> bool:
    """Write the CLI's chosen memories back to the shared graph so the app updates."""
    if is_disabled() or not labels:
        return False
    topic = prompt.strip().splitlines()[0][:70] if prompt.strip() else ""
    if len(topic) < MIN_TOPIC_CHARS:  # skip greetings and one-word pings
        return False
    try:
        from vibe.core.memory._neo4j import Neo4jKnowledgeGraphStore

        return Neo4jKnowledgeGraphStore(_config()).record_cli_session(
            session_label=topic,
            project_id="project:cli-requests",
            project_label="CLI requests · live from the terminal",
            concept_ids=[_concept_id(label) for label in labels],
            dataset=_dataset(),
        )
    except Exception:
        return False
