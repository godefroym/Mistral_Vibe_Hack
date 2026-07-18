from __future__ import annotations

import json

import httpx

from mneme.config import (
    API_RETRIES,
    API_TIMEOUT_S,
    CLUSTER_DISTANCE_THRESHOLD,
    CURATOR_MODEL,
    MIN_CLUSTER_SIZE,
    MISTRAL_API_URL,
    api_key,
)
from mneme.embeddings import cosine_similarity
from mneme.graph import Cluster, MemoryGraph, Node

_MIN_SIM = 1.0 - CLUSTER_DISTANCE_THRESHOLD

_NAMING_PROMPT = """You name a group of related project-memory notes.
Reply with JSON only: {"name": "..."} — a short topical label of 2-4 plain words
separated by spaces (e.g. "Deployment & Docker"), no camelCase, no quotes inside."""


def recluster(graph: MemoryGraph) -> bool:
    manual_ids = {c.id for c in graph.clusters if c.manual}
    unassigned = [
        n
        for n in graph.nodes
        if n.embedding and (n.cluster_id is None or n.cluster_id not in manual_ids)
    ]
    changed = False
    leftovers: list[Node] = []
    for node in unassigned:
        target = _closest_auto_cluster(node, graph, manual_ids)
        if target and target != node.cluster_id:
            node.cluster_id = target
            changed = True
        elif target is None and node.cluster_id is None:
            leftovers.append(node)
    changed = _form_new_clusters(leftovers, graph) or changed
    return changed


def _closest_auto_cluster(
    node: Node, graph: MemoryGraph, manual_ids: set[str]
) -> str | None:
    best_id: str | None = None
    best_sim = _MIN_SIM
    for cluster in graph.clusters:
        if cluster.id in manual_ids:
            continue
        members = [
            n.embedding
            for n in graph.nodes
            if n.cluster_id == cluster.id and n.embedding and n.id != node.id
        ]
        if not members:
            continue
        centroid = [sum(dim) / len(members) for dim in zip(*members, strict=True)]
        similarity = cosine_similarity(node.embedding, centroid)
        if similarity >= best_sim:
            best_sim = similarity
            best_id = cluster.id
    return best_id


def _form_new_clusters(leftovers: list[Node], graph: MemoryGraph) -> bool:
    changed = False
    pool = list(leftovers)
    while pool:
        seed = pool.pop(0)
        group = [seed] + [
            n
            for n in pool
            if cosine_similarity(seed.embedding, n.embedding) >= _MIN_SIM
        ]
        if len(group) < MIN_CLUSTER_SIZE:
            continue
        cluster = Cluster(name=_suggest_name([n.text for n in group]))
        graph.clusters.append(cluster)
        for node in group:
            node.cluster_id = cluster.id
        pool = [n for n in pool if n not in group]
        changed = True
    return changed


def _suggest_name(texts: list[str]) -> str:
    key = api_key()
    if not key:
        return "Emergent cluster"
    payload = {
        "model": CURATOR_MODEL,
        "temperature": 0.2,
        "response_format": {"type": "json_object"},
        "messages": [
            {"role": "system", "content": _NAMING_PROMPT},
            {"role": "user", "content": "\n".join(f"- {t}" for t in texts[:8])},
        ],
    }
    for _ in range(API_RETRIES + 1):
        try:
            response = httpx.post(
                f"{MISTRAL_API_URL}/chat/completions",
                headers={"Authorization": f"Bearer {key}"},
                json=payload,
                timeout=API_TIMEOUT_S,
            )
            response.raise_for_status()
            content = response.json()["choices"][0]["message"]["content"]
            name = json.loads(content).get("name", "")
            if isinstance(name, str) and name.strip():
                return name.strip()[:40]
        except (httpx.HTTPError, KeyError, TypeError, ValueError):
            continue
    return "Emergent cluster"
