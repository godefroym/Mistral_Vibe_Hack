from __future__ import annotations

from dataclasses import dataclass
from datetime import UTC, datetime, timedelta

from vibe.core.memory._extractor import GLOBAL_SCOPE
from vibe.core.memory.models import (
    KnowledgeEvidence,
    KnowledgeGraph,
    KnowledgeNode,
    KnowledgeNodeType,
    KnowledgeRelation,
)

DEMO_USER_ID = "user:demo"
DEMO_GENERATED_AT = "2026-07-18T12:00:00+00:00"
MAX_DEMO_SESSIONS_PER_PROJECT = 50
FAILURE_INTERVAL = 3
FAILURE_OFFSET = 2


@dataclass(frozen=True, slots=True)
class DemoProject:
    slug: str
    label: str
    concepts: tuple[str, ...]
    tools: tuple[str, ...]
    failures: tuple[str, ...]
    avoids: tuple[str, ...]


CONCEPT_CATEGORIES = {
    "Python": "language",
    "TypeScript": "language",
    "JavaScript": "language",
    "Rust": "language",
    "Go": "language",
    "React": "framework",
    "Next.js": "framework",
    "Vue": "framework",
    "FastAPI": "framework",
    "Django": "framework",
    "Tailwind CSS": "framework",
    "Google APIs": "api",
    "Stripe API": "api",
    "Mistral API": "api",
    "GitHub API": "api",
    "Mapbox API": "api",
    "Firebase": "api",
    "Supabase": "api",
    "Neo4j": "database",
    "PostgreSQL": "database",
    "Redis": "database",
    "Docker": "infrastructure",
    "Kubernetes": "infrastructure",
    "Terraform": "infrastructure",
    "Blue color palette": "color",
    "Red color palette": "color",
    "Green color palette": "color",
    "Orange color palette": "color",
    "Purple color palette": "color",
    "Dark theme": "theme",
    "Light theme": "theme",
    "Accessibility first": "practice",
    "Test-driven development": "practice",
    "REST API": "architecture",
    "Event-driven architecture": "architecture",
    "Microservices": "architecture",
}

DEMO_PROJECTS = (
    DemoProject(
        "firewatch",
        "FireWatch · Emergency command center",
        (
            "TypeScript",
            "React",
            "FastAPI",
            "Mapbox API",
            "PostgreSQL",
            "Red color palette",
            "Accessibility first",
            "Event-driven architecture",
        ),
        ("bash", "git", "pytest", "Playwright", "Docker", "curl"),
        ("Playwright", "Docker"),
        ("Blue color palette",),
    ),
    DemoProject(
        "greenroute",
        "GreenRoute · Sustainable logistics",
        (
            "Python",
            "FastAPI",
            "Mapbox API",
            "Google APIs",
            "Neo4j",
            "Green color palette",
            "Event-driven architecture",
        ),
        ("bash", "git", "pytest", "Docker", "Terraform", "curl"),
        ("Terraform",),
        ("Purple color palette",),
    ),
    DemoProject(
        "finpilot",
        "FinPilot · Personal finance copilot",
        (
            "TypeScript",
            "Next.js",
            "Stripe API",
            "PostgreSQL",
            "Redis",
            "Blue color palette",
            "Dark theme",
            "Test-driven development",
        ),
        ("bash", "git", "Vitest", "Playwright", "Docker", "Stripe CLI"),
        ("Stripe CLI", "Playwright"),
        ("Firebase",),
    ),
    DemoProject(
        "medlink",
        "MedLink · Care coordination portal",
        (
            "Python",
            "Django",
            "PostgreSQL",
            "Google APIs",
            "Light theme",
            "Accessibility first",
            "REST API",
        ),
        ("bash", "git", "pytest", "Docker", "ruff", "mypy"),
        ("mypy",),
        ("Dark theme",),
    ),
    DemoProject(
        "eduquest",
        "EduQuest · Adaptive learning platform",
        (
            "TypeScript",
            "Vue",
            "Mistral API",
            "Firebase",
            "Purple color palette",
            "Accessibility first",
            "Event-driven architecture",
        ),
        ("bash", "git", "Vitest", "Playwright", "Firebase CLI", "curl"),
        ("Firebase CLI",),
        ("Red color palette",),
    ),
    DemoProject(
        "shopwave",
        "ShopWave · Social commerce studio",
        (
            "TypeScript",
            "Next.js",
            "Tailwind CSS",
            "Stripe API",
            "Supabase",
            "Orange color palette",
            "Microservices",
        ),
        ("bash", "git", "Vitest", "Playwright", "Docker", "Supabase CLI"),
        ("Supabase CLI", "Docker"),
        ("Django",),
    ),
    DemoProject(
        "citypulse",
        "CityPulse · Urban intelligence map",
        (
            "JavaScript",
            "React",
            "Mapbox API",
            "Google APIs",
            "Neo4j",
            "Blue color palette",
            "REST API",
        ),
        ("bash", "git", "Jest", "Playwright", "Docker", "curl"),
        ("Jest",),
        ("Light theme",),
    ),
    DemoProject(
        "devflow",
        "DevFlow · Engineering productivity hub",
        (
            "Go",
            "TypeScript",
            "GitHub API",
            "PostgreSQL",
            "Redis",
            "Dark theme",
            "Test-driven development",
            "Microservices",
        ),
        ("bash", "git", "go test", "Docker", "Kubernetes", "GitHub CLI"),
        ("Kubernetes",),
        ("PHP",),
    ),
    DemoProject(
        "travelmate",
        "TravelMate · Collaborative trip planner",
        (
            "TypeScript",
            "React",
            "Google APIs",
            "Mapbox API",
            "Supabase",
            "Orange color palette",
            "REST API",
        ),
        ("bash", "git", "Vitest", "Playwright", "Supabase CLI", "curl"),
        ("Playwright",),
        ("Dark theme",),
    ),
    DemoProject(
        "foodrescue",
        "FoodRescue · Community surplus network",
        (
            "Python",
            "FastAPI",
            "React",
            "PostgreSQL",
            "Google APIs",
            "Green color palette",
            "Accessibility first",
        ),
        ("bash", "git", "pytest", "Docker", "ruff", "curl"),
        ("Docker",),
        ("Stripe API",),
    ),
    DemoProject(
        "eventspark",
        "EventSpark · Live event experience",
        (
            "JavaScript",
            "Vue",
            "Firebase",
            "Stripe API",
            "Redis",
            "Purple color palette",
            "Event-driven architecture",
        ),
        ("bash", "git", "Jest", "Firebase CLI", "Playwright", "curl"),
        ("Firebase CLI",),
        ("Blue color palette",),
    ),
    DemoProject(
        "homeenergy",
        "HomeEnergy · Smart energy optimizer",
        (
            "Rust",
            "Python",
            "FastAPI",
            "Neo4j",
            "Redis",
            "Green color palette",
            "Event-driven architecture",
        ),
        ("bash", "git", "cargo test", "pytest", "Docker", "Kubernetes"),
        ("cargo test", "Kubernetes"),
        ("Orange color palette",),
    ),
)

GLOBAL_PREFERENCES = (
    "Python",
    "TypeScript",
    "Google APIs",
    "PostgreSQL",
    "Docker",
    "Accessibility first",
    "Test-driven development",
    "Dark theme",
)


def build_demo_knowledge_graph(
    *, project_count: int = len(DEMO_PROJECTS), sessions_per_project: int = 8
) -> KnowledgeGraph:
    if not 1 <= project_count <= len(DEMO_PROJECTS):
        raise ValueError(f"project_count must be between 1 and {len(DEMO_PROJECTS)}")
    if not 1 <= sessions_per_project <= MAX_DEMO_SESSIONS_PER_PROJECT:
        raise ValueError(
            "sessions_per_project must be between 1 and "
            f"{MAX_DEMO_SESSIONS_PER_PROJECT}"
        )

    graph = KnowledgeGraph(generated_at=DEMO_GENERATED_AT)
    graph.add_node(
        KnowledgeNode(
            id=DEMO_USER_ID,
            type=KnowledgeNodeType.USER,
            label="Godefroy · Demo user",
            category="user",
        )
    )
    profiles = DEMO_PROJECTS[:project_count]
    observed_start = datetime(2026, 1, 5, 9, tzinfo=UTC)

    for project_index, profile in enumerate(profiles):
        project_id = f"project:demo:{profile.slug}"
        graph.add_node(
            KnowledgeNode(
                id=project_id,
                type=KnowledgeNodeType.PROJECT,
                label=profile.label,
                category="project",
            )
        )
        for session_index in range(sessions_per_project):
            session_id = f"demo-{profile.slug}-{session_index + 1:02d}"
            session_node_id = f"session:{session_id}"
            observed_at = (
                observed_start + timedelta(days=project_index * 11 + session_index)
            ).isoformat()
            graph.add_node(
                KnowledgeNode(
                    id=session_node_id,
                    type=KnowledgeNodeType.SESSION,
                    label=f"{profile.slug} · session {session_index + 1}",
                    category="session",
                )
            )
            graph.add_edge(
                source_id=DEMO_USER_ID,
                relation=KnowledgeRelation.STARTED,
                target_id=session_node_id,
                scope=project_id,
                confidence=1.0,
            )
            graph.add_edge(
                source_id=session_node_id,
                relation=KnowledgeRelation.IN_PROJECT,
                target_id=project_id,
                scope=project_id,
                confidence=1.0,
            )
            memory_label = (
                f"Session {session_index + 1} on {profile.label}: selected "
                f"{profile.concepts[session_index % len(profile.concepts)]}, used "
                f"{profile.tools[session_index % len(profile.tools)]}, and recorded "
                "the implementation outcome for future continuation."
            )
            memory_id = f"memory:{session_id}"
            graph.add_node(
                KnowledgeNode(
                    id=memory_id,
                    type=KnowledgeNodeType.MEMORY,
                    label=memory_label,
                    category="assistant_response",
                )
            )
            graph.add_edge(
                source_id=session_node_id,
                relation=KnowledgeRelation.RECORDED,
                target_id=memory_id,
                scope=project_id,
                confidence=0.85,
                evidence=_evidence(
                    session_id, session_index, observed_at, memory_label
                ),
            )

            for offset in range(4):
                concept = profile.concepts[
                    (session_index * 2 + offset) % len(profile.concepts)
                ]
                _add_concept_node(graph, concept)
                graph.add_edge(
                    source_id=project_id,
                    relation=(
                        KnowledgeRelation.PREFERS
                        if concept in profile.concepts[:4]
                        else KnowledgeRelation.USES
                    ),
                    target_id=_concept_id(concept),
                    scope=project_id,
                    confidence=0.86 if concept in profile.concepts[:4] else 0.68,
                    evidence=_evidence(
                        session_id,
                        session_index,
                        observed_at,
                        f"Selected {concept} for {profile.label}.",
                    ),
                )

            for offset in range(3):
                tool = profile.tools[(session_index + offset) % len(profile.tools)]
                _add_tool_node(graph, tool)
                graph.add_edge(
                    source_id=project_id,
                    relation=KnowledgeRelation.USED_TOOL,
                    target_id=_tool_id(tool),
                    scope=project_id,
                    confidence=0.82,
                    evidence=_evidence(
                        session_id,
                        session_index,
                        observed_at,
                        f"Called tool {tool} while working on {profile.label}.",
                    ),
                )

            if session_index % FAILURE_INTERVAL == FAILURE_OFFSET:
                failed_tool = profile.failures[
                    (session_index // FAILURE_INTERVAL) % len(profile.failures)
                ]
                _add_tool_node(graph, failed_tool)
                graph.add_edge(
                    source_id=project_id,
                    relation=KnowledgeRelation.FAILED_WITH,
                    target_id=_tool_id(failed_tool),
                    scope=project_id,
                    confidence=0.94,
                    evidence=_evidence(
                        session_id,
                        session_index,
                        observed_at,
                        f"{failed_tool} failed during integration; fallback recorded.",
                    ),
                )

            if session_index == 0:
                for avoided in profile.avoids:
                    _add_concept_node(graph, avoided)
                    graph.add_edge(
                        source_id=project_id,
                        relation=KnowledgeRelation.AVOIDS,
                        target_id=_concept_id(avoided),
                        scope=project_id,
                        confidence=0.97,
                        evidence=_evidence(
                            session_id,
                            session_index,
                            observed_at,
                            f"Avoid {avoided} for {profile.label}.",
                        ),
                    )

    all_sessions = [
        f"demo-{profile.slug}-{session_index + 1:02d}"
        for profile in profiles
        for session_index in range(sessions_per_project)
    ]
    for preference_index, concept in enumerate(GLOBAL_PREFERENCES):
        _add_concept_node(graph, concept)
        for evidence_index in range(min(5, len(all_sessions))):
            session_id = all_sessions[
                (preference_index * 7 + evidence_index * 3) % len(all_sessions)
            ]
            graph.add_edge(
                source_id=DEMO_USER_ID,
                relation=KnowledgeRelation.PREFERS,
                target_id=_concept_id(concept),
                scope=GLOBAL_SCOPE,
                confidence=0.91,
                evidence=KnowledgeEvidence(
                    session_id=session_id,
                    message_id=f"global-{preference_index}-{evidence_index}",
                    excerpt=f"I usually prefer {concept} across my projects.",
                    observed_at=(
                        observed_start + timedelta(days=preference_index * 9)
                    ).isoformat(),
                ),
            )

    _add_concept_node(graph, "PHP")
    graph.add_edge(
        source_id=DEMO_USER_ID,
        relation=KnowledgeRelation.AVOIDS,
        target_id=_concept_id("PHP"),
        scope=GLOBAL_SCOPE,
        confidence=0.96,
        evidence=KnowledgeEvidence(
            session_id=all_sessions[0],
            message_id="global-avoid-php",
            excerpt="Avoid PHP unless a legacy project explicitly requires it.",
            observed_at=observed_start.isoformat(),
        ),
    )
    return graph


def _concept_id(label: str) -> str:
    return f"concept:demo:{_slug(label)}"


def _tool_id(label: str) -> str:
    return f"tool:demo:{_slug(label)}"


def _slug(label: str) -> str:
    return "-".join(
        part
        for part in "".join(
            char.lower() if char.isalnum() else " " for char in label
        ).split()
    )


def _add_concept_node(graph: KnowledgeGraph, label: str) -> None:
    graph.add_node(
        KnowledgeNode(
            id=_concept_id(label),
            type=KnowledgeNodeType.CONCEPT,
            label=label,
            category=CONCEPT_CATEGORIES.get(label, "technology"),
        )
    )


def _add_tool_node(graph: KnowledgeGraph, label: str) -> None:
    graph.add_node(
        KnowledgeNode(
            id=_tool_id(label),
            type=KnowledgeNodeType.TOOL,
            label=label,
            category="tool",
        )
    )


def _evidence(
    session_id: str, session_index: int, observed_at: str, excerpt: str
) -> KnowledgeEvidence:
    return KnowledgeEvidence(
        session_id=session_id,
        message_id=f"message-{session_index + 1:02d}-{_slug(excerpt)[:32]}",
        excerpt=excerpt,
        observed_at=observed_at,
    )
