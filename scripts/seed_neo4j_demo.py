from __future__ import annotations

import argparse
from pathlib import Path

from vibe.core.config import Neo4jMemoryConfig
from vibe.core.memory._demo import DEMO_PROJECTS, build_demo_knowledge_graph
from vibe.core.memory._neo4j import Neo4jKnowledgeGraphStore
from vibe.core.memory._store import KnowledgeGraphStore
from vibe.core.memory._visualization import save_knowledge_graph_visualization


def main() -> None:
    parser = argparse.ArgumentParser(
        description="Seed a rich, deterministic Vibe session-memory graph in Neo4j."
    )
    parser.add_argument("--uri", default="bolt://localhost:7687")
    parser.add_argument("--username", default="neo4j")
    parser.add_argument("--password-env-var", default="NEO4J_PASSWORD")
    parser.add_argument("--database", default="neo4j")
    parser.add_argument("--no-auth", action="store_true")
    parser.add_argument(
        "--projects", type=int, default=len(DEMO_PROJECTS), metavar="COUNT"
    )
    parser.add_argument("--sessions-per-project", type=int, default=8)
    parser.add_argument(
        "--output-dir", type=Path, default=Path("~/.vibe/demo-memory").expanduser()
    )
    args = parser.parse_args()

    graph = build_demo_knowledge_graph(
        project_count=args.projects, sessions_per_project=args.sessions_per_project
    )
    output_dir = args.output_dir.expanduser().resolve()
    local_store = KnowledgeGraphStore(output_dir)
    local_store.save(graph)
    html_path = save_knowledge_graph_visualization(
        graph,
        output_path=output_dir / "knowledge_graph.html",
        current_project_id="project:demo:firewatch",
    )

    config = Neo4jMemoryConfig(
        enabled=True,
        uri=args.uri,
        username=args.username,
        password_env_var="" if args.no_auth else args.password_env_var,
        database=args.database,
    )
    result = Neo4jKnowledgeGraphStore(config).sync(graph, dataset="demo")

    print(
        f"Seeded {result.node_count} knowledge nodes, {result.edge_count} domain "
        f"relationships and {result.evidence_count} evidence nodes in "
        f"Neo4j database '{result.database}' (dataset '{result.dataset}')."
    )
    print(f"Local JSON: {local_store.path}")
    print(f"Local visualization: {html_path}")
    print(
        'Cypher: MATCH path=(project:Project {dataset: "demo"})-[relation]->'
        "(target:VibeMemory) WHERE NOT target:Evidence RETURN path LIMIT 250"
    )


if __name__ == "__main__":
    main()
