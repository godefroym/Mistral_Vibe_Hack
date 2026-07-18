from __future__ import annotations

from dataclasses import dataclass, field
from datetime import UTC, datetime, timedelta

from vibe.core.config import Neo4jMemoryConfig
from vibe.core.memory._neo4j import Neo4jKnowledgeGraphStore
from vibe.core.memory.models import (
    KnowledgeEvidence,
    KnowledgeGraph,
    KnowledgeNode,
    KnowledgeNodeType,
    KnowledgeRelation,
)

DATASET = "vibe"
LOCAL_USER_ID = "user:local"
GLOBAL_SCOPE = "global"

CONCEPT_CATEGORY = {
    "Python": "language",
    "TypeScript": "language",
    "Go": "language",
    "SQL": "language",
    "FastAPI": "framework",
    "Starlette": "framework",
    "React": "framework",
    "Next.js": "framework",
    "Tailwind CSS": "framework",
    "Textual": "framework",
    "GraphQL": "framework",
    "Airflow": "framework",
    "dbt": "framework",
    "Node.js": "framework",
    "Stripe API": "api",
    "Mistral API": "api",
    "GitHub API": "api",
    "OpenAI API": "api",
    "PostgreSQL": "database",
    "Redis": "database",
    "Neo4j": "database",
    "Dark theme": "theme",
}


@dataclass(frozen=True)
class Session:
    topic: str
    prefers: tuple[str, ...] = ()
    uses: tuple[str, ...] = ()
    tools: tuple[str, ...] = ()
    failed: str | None = None


@dataclass(frozen=True)
class Project:
    slug: str
    label: str
    avoid: str | None = None
    sessions: tuple[Session, ...] = field(default_factory=tuple)


PROJECTS = (
    Project(
        "vibe-cli",
        "vibe-cli · terminal coding agent",
        avoid="pip",
        sessions=(
            Session(
                "Refactor agent-loop streaming events",
                prefers=("Python", "Textual"),
                uses=("Starlette",),
                tools=("uv", "pyright"),
            ),
            Session(
                "Fix strict pyright errors in _loop.py",
                prefers=("Python",),
                tools=("pyright", "ruff", "git"),
                failed="mypy",
            ),
            Session(
                "Add Neo4j session-memory backend",
                prefers=("Python", "Neo4j"),
                uses=("Starlette",),
                tools=("uv", "pytest", "Docker"),
            ),
            Session(
                "Speed up TUI first paint",
                prefers=("Python", "Textual"),
                tools=("pytest", "git"),
            ),
        ),
    ),
    Project(
        "checkout-service",
        "checkout-service · payments API",
        avoid="Firebase",
        sessions=(
            Session(
                "Add Stripe webhook handler with signature check",
                prefers=("Python", "FastAPI", "Stripe API"),
                tools=("Docker", "pytest"),
            ),
            Session(
                "Make payment retries idempotent",
                prefers=("FastAPI",),
                uses=("PostgreSQL", "Redis"),
                tools=("pytest", "git"),
                failed="Playwright",
            ),
            Session(
                "Move session store to Redis",
                prefers=("Redis",),
                uses=("FastAPI", "PostgreSQL"),
                tools=("Docker", "curl"),
            ),
            Session(
                "Dockerize the service for staging",
                uses=("FastAPI",),
                tools=("Docker", "git"),
            ),
        ),
    ),
    Project(
        "web-dashboard",
        "web-dashboard · analytics UI",
        avoid="Light theme",
        sessions=(
            Session(
                "Migrate to the Next.js app router",
                prefers=("TypeScript", "Next.js"),
                uses=("React",),
                tools=("Vitest", "git"),
            ),
            Session(
                "Design system dark-theme tokens",
                prefers=("Tailwind CSS", "Dark theme"),
                uses=("React",),
                tools=("Vitest",),
            ),
            Session(
                "Fix SSR hydration mismatch",
                prefers=("Next.js",),
                uses=("React", "TypeScript"),
                tools=("git", "Playwright"),
                failed="Playwright",
            ),
        ),
    ),
    Project(
        "ml-gateway",
        "ml-gateway · LLM proxy",
        sessions=(
            Session(
                "Stream Mistral completions over SSE",
                prefers=("Python", "FastAPI", "Mistral API"),
                uses=("Redis",),
                tools=("uv", "curl"),
            ),
            Session(
                "Cache embeddings in Redis",
                prefers=("Redis", "Mistral API"),
                uses=("FastAPI",),
                tools=("pytest", "Docker"),
            ),
            Session(
                "Rate-limit and retry on 429",
                prefers=("FastAPI",),
                uses=("Redis",),
                tools=("pytest", "git"),
            ),
        ),
    ),
    Project(
        "data-pipeline",
        "data-pipeline · analytics ETL",
        sessions=(
            Session(
                "Backfill dbt staging models",
                prefers=("Python", "dbt", "SQL"),
                uses=("PostgreSQL",),
                tools=("git", "Docker"),
            ),
            Session(
                "Fix Airflow DAG scheduling drift",
                prefers=("Airflow",),
                uses=("Python", "PostgreSQL"),
                tools=("Docker", "git"),
                failed="Docker",
            ),
            Session(
                "Optimize a slow Postgres aggregate",
                prefers=("SQL", "PostgreSQL"),
                tools=("git",),
            ),
        ),
    ),
    Project(
        "mobile-api",
        "mobile-api · GraphQL backend",
        sessions=(
            Session(
                "Add GraphQL subscriptions for the feed",
                prefers=("TypeScript", "GraphQL", "Node.js"),
                uses=("PostgreSQL",),
                tools=("git", "Vitest"),
            ),
            Session(
                "Cursor-paginate the activity feed",
                prefers=("GraphQL",),
                uses=("PostgreSQL", "TypeScript"),
                tools=("Vitest",),
            ),
            Session(
                "GitHub OAuth device login",
                prefers=("GitHub API", "TypeScript"),
                uses=("Node.js",),
                tools=("curl", "git"),
            ),
        ),
    ),
)


def _concept_id(label: str) -> str:
    return f"concept:{label.lower().replace(' ', '-')}"


def _tool_id(label: str) -> str:
    return f"tool:{label.lower().replace(' ', '-')}"


def build_graph() -> KnowledgeGraph:
    graph = KnowledgeGraph()
    graph.add_node(
        KnowledgeNode(id=LOCAL_USER_ID, type=KnowledgeNodeType.USER, label="Wassim")
    )
    start = datetime.now(UTC) - timedelta(days=40)
    day = 0
    for project in PROJECTS:
        project_id = f"project:{project.slug}"
        graph.add_node(
            KnowledgeNode(
                id=project_id, type=KnowledgeNodeType.PROJECT, label=project.label
            )
        )
        for index, session in enumerate(project.sessions, start=1):
            day += 2
            session_raw = f"{project.slug}-{index:02d}"
            session_id = f"session:{session_raw}"
            observed = (start + timedelta(days=day)).isoformat()
            graph.add_node(
                KnowledgeNode(
                    id=session_id,
                    type=KnowledgeNodeType.SESSION,
                    label=session.topic,
                    category="session",
                )
            )
            graph.add_edge(
                source_id=LOCAL_USER_ID,
                relation=KnowledgeRelation.STARTED,
                target_id=session_id,
                scope=project_id,
                confidence=1.0,
            )
            graph.add_edge(
                source_id=session_id,
                relation=KnowledgeRelation.IN_PROJECT,
                target_id=project_id,
                scope=project_id,
                confidence=1.0,
            )
            _add_concepts(graph, project_id, session_raw, observed, session)
        if project.avoid:
            _add_concept_node(graph, project.avoid)
            graph.add_edge(
                source_id=project_id,
                relation=KnowledgeRelation.AVOIDS,
                target_id=_concept_id(project.avoid),
                scope=project_id,
                confidence=0.95,
                evidence=KnowledgeEvidence(
                    session_id=f"{project.slug}-01",
                    excerpt=f"Decided against {project.avoid} for {project.label}.",
                    observed_at=start.isoformat(),
                ),
            )
    return graph


def _add_concept_node(graph: KnowledgeGraph, label: str) -> None:
    graph.add_node(
        KnowledgeNode(
            id=_concept_id(label),
            type=KnowledgeNodeType.CONCEPT,
            label=label,
            category=CONCEPT_CATEGORY.get(label, "general"),
        )
    )


def _add_concepts(
    graph: KnowledgeGraph,
    project_id: str,
    session_raw: str,
    observed: str,
    session: Session,
) -> None:
    for concept in session.prefers:
        _add_concept_node(graph, concept)
        graph.add_edge(
            source_id=project_id,
            relation=KnowledgeRelation.PREFERS,
            target_id=_concept_id(concept),
            scope=project_id,
            confidence=0.9,
            evidence=KnowledgeEvidence(
                session_id=session_raw,
                excerpt=f"{session.topic}: went with {concept}.",
                observed_at=observed,
            ),
        )
    for concept in session.uses:
        _add_concept_node(graph, concept)
        graph.add_edge(
            source_id=project_id,
            relation=KnowledgeRelation.USES,
            target_id=_concept_id(concept),
            scope=project_id,
            confidence=0.7,
            evidence=KnowledgeEvidence(
                session_id=session_raw,
                excerpt=f"{session.topic}: using {concept}.",
                observed_at=observed,
            ),
        )
    for tool in session.tools:
        graph.add_node(
            KnowledgeNode(
                id=_tool_id(tool),
                type=KnowledgeNodeType.TOOL,
                label=tool,
                category="tool",
            )
        )
        graph.add_edge(
            source_id=project_id,
            relation=KnowledgeRelation.USED_TOOL,
            target_id=_tool_id(tool),
            scope=project_id,
            confidence=0.8,
            evidence=KnowledgeEvidence(
                session_id=session_raw,
                excerpt=f"Ran {tool} during '{session.topic}'.",
                observed_at=observed,
            ),
        )
    if session.failed:
        graph.add_node(
            KnowledgeNode(
                id=_tool_id(session.failed),
                type=KnowledgeNodeType.TOOL,
                label=session.failed,
                category="tool",
            )
        )
        graph.add_edge(
            source_id=project_id,
            relation=KnowledgeRelation.FAILED_WITH,
            target_id=_tool_id(session.failed),
            scope=project_id,
            confidence=0.9,
            evidence=KnowledgeEvidence(
                session_id=session_raw,
                excerpt=f"{session.failed} failed while working on '{session.topic}'.",
                observed_at=observed,
            ),
        )


def main() -> None:
    graph = build_graph()
    config = Neo4jMemoryConfig(
        enabled=True, uri="bolt://localhost:7687", password_env_var="", database="neo4j"
    )
    result = Neo4jKnowledgeGraphStore(config).sync(graph, dataset=DATASET)
    print(
        f"Seeded {result.node_count} nodes, {result.edge_count} relationships, "
        f"{result.evidence_count} evidence in Neo4j dataset '{result.dataset}'."
    )


if __name__ == "__main__":
    main()
