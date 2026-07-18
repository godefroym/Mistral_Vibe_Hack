from __future__ import annotations

import json
import os
from pathlib import Path
import tempfile

from vibe.core.memory.models import KnowledgeGraph

GRAPH_VISUALIZATION_FILENAME = "knowledge_graph.html"
_GRAPH_PAYLOAD_PLACEHOLDER = "__VIBE_GRAPH_PAYLOAD__"


def render_knowledge_graph_html(
    graph: KnowledgeGraph, *, current_project_id: str
) -> str:
    payload = {
        "current_project_id": current_project_id,
        **graph.model_dump(mode="json"),
    }
    serialized = json.dumps(payload, ensure_ascii=False, separators=(",", ":"))
    # JSON is embedded inside a script element. Escape HTML-significant characters
    # so a filesystem path, tool name, or evidence excerpt cannot close the script.
    serialized = (
        serialized
        .replace("&", r"\u0026")
        .replace("<", r"\u003c")
        .replace(">", r"\u003e")
    )
    return _GRAPH_HTML_TEMPLATE.replace(_GRAPH_PAYLOAD_PLACEHOLDER, serialized)


def save_knowledge_graph_visualization(
    graph: KnowledgeGraph, *, output_path: Path, current_project_id: str
) -> Path:
    output_path.parent.mkdir(parents=True, exist_ok=True)
    html = render_knowledge_graph_html(graph, current_project_id=current_project_id)
    temporary_path: Path | None = None
    try:
        with tempfile.NamedTemporaryFile(
            mode="w",
            suffix=".html.tmp",
            dir=output_path.parent,
            delete=False,
            encoding="utf-8",
        ) as stream:
            temporary_path = Path(stream.name)
            stream.write(html)
            stream.flush()
            os.fsync(stream.fileno())
        os.replace(temporary_path, output_path)
    finally:
        if temporary_path is not None and temporary_path.exists():
            temporary_path.unlink()
    return output_path


_GRAPH_HTML_TEMPLATE = r"""<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Vibe session memory graph</title>
  <style>
    :root {
      color-scheme: light dark;
      --bg: #f6f7fb;
      --panel: #ffffff;
      --text: #172033;
      --muted: #687188;
      --border: #dce1eb;
      --user: #7c3aed;
      --project: #2563eb;
      --session: #64748b;
      --memory: #0891b2;
      --concept: #059669;
      --tool: #d97706;
      --failure: #dc2626;
      --shadow: 0 10px 30px rgba(23, 32, 51, 0.08);
    }
    @media (prefers-color-scheme: dark) {
      :root {
        --bg: #0d111b;
        --panel: #151b28;
        --text: #edf1f7;
        --muted: #9ca8bc;
        --border: #2b3445;
        --user: #a78bfa;
        --project: #60a5fa;
        --session: #94a3b8;
        --memory: #22d3ee;
        --concept: #34d399;
        --tool: #fbbf24;
        --failure: #fb7185;
        --shadow: 0 10px 30px rgba(0, 0, 0, 0.24);
      }
    }
    * { box-sizing: border-box; }
    body {
      background: var(--bg);
      color: var(--text);
      font: 14px/1.45 ui-sans-serif, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
      margin: 0;
    }
    main { margin: 0 auto; max-width: 1440px; padding: 24px; }
    h1 { font-size: clamp(22px, 3vw, 32px); margin: 0; }
    h2 { font-size: 16px; margin: 0 0 12px; }
    .subtitle { color: var(--muted); margin: 5px 0 0; }
    .header {
      align-items: flex-end;
      display: flex;
      flex-wrap: wrap;
      gap: 16px;
      justify-content: space-between;
      margin-bottom: 18px;
    }
    .stats { display: flex; flex-wrap: wrap; gap: 8px; }
    .stat {
      background: var(--panel);
      border: 1px solid var(--border);
      border-radius: 10px;
      min-width: 84px;
      padding: 8px 12px;
      text-align: center;
    }
    .stat strong { display: block; font-size: 18px; font-weight: 600; }
    .stat span { color: var(--muted); font-size: 12px; }
    .workspace {
      display: grid;
      gap: 16px;
      grid-template-columns: minmax(0, 1fr) 300px;
    }
    .panel {
      background: var(--panel);
      border: 1px solid var(--border);
      border-radius: 14px;
      box-shadow: var(--shadow);
    }
    .graph-panel { min-height: 650px; overflow: hidden; position: relative; }
    #graph { cursor: grab; display: block; height: 650px; width: 100%; }
    #graph:active { cursor: grabbing; }
    .legend {
      align-items: center;
      background: color-mix(in srgb, var(--panel) 90%, transparent);
      border: 1px solid var(--border);
      border-radius: 10px;
      display: flex;
      flex-wrap: wrap;
      gap: 12px;
      left: 14px;
      padding: 8px 10px;
      position: absolute;
      top: 14px;
      z-index: 2;
    }
    .legend-item { align-items: center; display: inline-flex; gap: 5px; }
    .dot { border-radius: 50%; height: 9px; width: 9px; }
    .failure-line { border-top: 2px dashed var(--failure); width: 18px; }
    .hint {
      bottom: 12px;
      color: var(--muted);
      left: 0;
      pointer-events: none;
      position: absolute;
      right: 0;
      text-align: center;
    }
    aside { padding: 18px; }
    .node-heading { align-items: center; display: flex; gap: 9px; }
    .node-heading .dot { flex: 0 0 auto; height: 12px; width: 12px; }
    .node-label { font-size: 18px; font-weight: 600; overflow-wrap: anywhere; }
    .node-meta { color: var(--muted); margin: 5px 0 18px 21px; }
    .connections { display: grid; gap: 8px; }
    .connection {
      border-top: 1px solid var(--border);
      padding-top: 8px;
    }
    .relation {
      border: 1px solid var(--border);
      border-radius: 999px;
      color: var(--muted);
      display: inline-block;
      font-size: 11px;
      margin-right: 5px;
      padding: 1px 6px;
    }
    .connection.failed .relation { border-color: var(--failure); color: var(--failure); }
    .connection-label { font-weight: 600; overflow-wrap: anywhere; }
    .evidence { color: var(--muted); font-size: 12px; margin-top: 4px; }
    .empty { color: var(--muted); }
    .link { stroke: var(--border); stroke-opacity: 0.82; }
    .link.prefers { stroke: var(--concept); }
    .link.used_tool { stroke: var(--tool); }
    .link.failed_with { stroke: var(--failure); stroke-dasharray: 6 4; }
    .link.dimmed, .node.dimmed { opacity: 0.12; }
    .node circle { stroke: var(--panel); stroke-width: 2.5px; }
    .node.current-project circle { stroke: var(--text); stroke-width: 4px; }
    .node.selected circle { stroke: var(--text); stroke-width: 4px; }
    .node text {
      fill: var(--text);
      font-size: 12px;
      paint-order: stroke;
      pointer-events: none;
      stroke: var(--panel);
      stroke-linejoin: round;
      stroke-width: 4px;
      text-anchor: middle;
    }
    .edge-label {
      fill: var(--muted);
      font-size: 10px;
      paint-order: stroke;
      pointer-events: none;
      stroke: var(--panel);
      stroke-width: 3px;
      text-anchor: middle;
    }
    @media (max-width: 860px) {
      main { padding: 14px; }
      .workspace { grid-template-columns: 1fr; }
      .graph-panel, #graph { min-height: 520px; height: 520px; }
    }
  </style>
</head>
<body>
  <main>
    <div class="header">
      <div>
        <h1>Session memory graph</h1>
        <p class="subtitle" id="generated-at"></p>
      </div>
      <div class="stats" aria-label="Graph statistics">
        <div class="stat"><strong id="session-count">0</strong><span>sessions</span></div>
        <div class="stat"><strong id="project-count">0</strong><span>projects</span></div>
        <div class="stat"><strong id="fact-count">0</strong><span>facts</span></div>
        <div class="stat"><strong id="failure-count">0</strong><span>failures</span></div>
      </div>
    </div>
    <div class="workspace">
      <section class="panel graph-panel" aria-label="Interactive knowledge graph">
        <div class="legend" aria-label="Legend">
          <span class="legend-item"><span class="dot" style="background:var(--user)"></span>User</span>
          <span class="legend-item"><span class="dot" style="background:var(--project)"></span>Project</span>
          <span class="legend-item"><span class="dot" style="background:var(--session)"></span>Session</span>
          <span class="legend-item"><span class="dot" style="background:var(--memory)"></span>Past context</span>
          <span class="legend-item"><span class="dot" style="background:var(--concept)"></span>Preference</span>
          <span class="legend-item"><span class="dot" style="background:var(--tool)"></span>Tool</span>
          <span class="legend-item"><span class="failure-line"></span>Failure</span>
        </div>
        <svg id="graph" role="img" aria-label="Network of users, projects, sessions, preferences, and tools"></svg>
        <div class="hint">Drag nodes · scroll to zoom · click to inspect</div>
      </section>
      <aside class="panel" aria-live="polite">
        <h2>Selected node</h2>
        <div class="node-heading">
          <span class="dot" id="selected-dot"></span>
          <span class="node-label" id="selected-label"></span>
        </div>
        <div class="node-meta" id="selected-meta"></div>
        <h2>Connections</h2>
        <div class="connections" id="connections"></div>
      </aside>
    </div>
  </main>
  <script src="https://cdn.jsdelivr.net/npm/d3@7.9.0/dist/d3.min.js"></script>
  <script>
    const graph = __VIBE_GRAPH_PAYLOAD__;
    const colors = {
      user: "var(--user)", project: "var(--project)", session: "var(--session)",
      memory: "var(--memory)", concept: "var(--concept)", tool: "var(--tool)"
    };
    const shortLabel = node => {
      if (node.type === "project") return node.label.split("/").filter(Boolean).at(-1);
      if (node.type === "session") return `session ${node.label.slice(0, 8)}`;
      if (node.type === "memory") return node.label.length > 42 ? `${node.label.slice(0, 39)}…` : node.label;
      return node.label;
    };
    const radius = node => ({ user: 18, project: 16, session: 9, memory: 8, concept: 13, tool: 11 })[node.type] || 10;
    const nodes = graph.nodes.map(node => ({ ...node }));
    const nodeById = new Map(nodes.map(node => [node.id, node]));
    const links = graph.edges.map(edge => ({ ...edge, source: edge.source_id, target: edge.target_id }));
    const graphElement = document.getElementById("graph");
    const width = graphElement.clientWidth || 900;
    const height = graphElement.clientHeight || 650;
    const svg = d3.select(graphElement).attr("viewBox", [0, 0, width, height]);
    const scene = svg.append("g");

    document.getElementById("generated-at").textContent = `Generated locally ${new Date(graph.generated_at).toLocaleString()}`;
    document.getElementById("session-count").textContent = nodes.filter(node => node.type === "session").length;
    document.getElementById("project-count").textContent = nodes.filter(node => node.type === "project").length;
    document.getElementById("fact-count").textContent = links.length;
    document.getElementById("failure-count").textContent = links.filter(link => link.relation === "failed_with").length;

    const link = scene.append("g").selectAll("line").data(links).join("line")
      .attr("class", item => `link ${item.relation}`)
      .attr("stroke-width", item => item.relation === "failed_with" ? 3 : Math.max(1, item.confidence * 2));
    const edgeLabel = scene.append("g").selectAll("text")
      .data(links.filter(item => ["prefers", "avoids", "failed_with"].includes(item.relation)))
      .join("text").attr("class", "edge-label")
      .text(item => `${item.relation.replace("_with", "")} ×${item.occurrences}`);
    const node = scene.append("g").selectAll("g").data(nodes).join("g")
      .attr("class", item => `node${item.id === graph.current_project_id ? " current-project" : ""}`)
      .style("cursor", "pointer");
    node.append("circle").attr("r", radius).attr("fill", item => colors[item.type]);
    node.append("text").attr("y", item => radius(item) + 14).text(shortLabel);
    node.append("title").text(item => `${item.label} · ${item.category || item.type}`);

    function relationEvidence(item) {
      const evidence = item.evidence?.[0]?.excerpt;
      return evidence ? evidence : `${item.occurrences} observation(s), ${Math.round(item.confidence * 100)}% confidence`;
    }
    function selectNode(selectedId) {
      const selected = nodeById.get(selectedId);
      if (!selected) return;
      const connected = links.filter(item => {
        const sourceId = typeof item.source === "string" ? item.source : item.source.id;
        const targetId = typeof item.target === "string" ? item.target : item.target.id;
        return sourceId === selectedId || targetId === selectedId;
      });
      const adjacentIds = new Set([selectedId]);
      connected.forEach(item => {
        adjacentIds.add(typeof item.source === "string" ? item.source : item.source.id);
        adjacentIds.add(typeof item.target === "string" ? item.target : item.target.id);
      });
      node.classed("selected", item => item.id === selectedId).classed("dimmed", item => !adjacentIds.has(item.id));
      link.classed("dimmed", item => !connected.includes(item));
      edgeLabel.classed("dimmed", item => !connected.includes(item));
      document.getElementById("selected-dot").style.background = colors[selected.type];
      document.getElementById("selected-label").textContent = shortLabel(selected);
      document.getElementById("selected-meta").textContent = selected.category || selected.type;
      const connections = document.getElementById("connections");
      connections.replaceChildren();
      if (!connected.length) {
        const empty = document.createElement("div");
        empty.className = "empty";
        empty.textContent = "No connections";
        connections.appendChild(empty);
        return;
      }
      connected.forEach(item => {
        const sourceId = typeof item.source === "string" ? item.source : item.source.id;
        const targetId = typeof item.target === "string" ? item.target : item.target.id;
        const other = nodeById.get(sourceId === selectedId ? targetId : sourceId);
        const row = document.createElement("div");
        row.className = `connection${item.relation === "failed_with" ? " failed" : ""}`;
        const relation = document.createElement("span");
        relation.className = "relation";
        relation.textContent = item.relation;
        const label = document.createElement("span");
        label.className = "connection-label";
        label.textContent = other ? shortLabel(other) : "Unknown node";
        const evidence = document.createElement("div");
        evidence.className = "evidence";
        evidence.textContent = relationEvidence(item);
        row.append(relation, label, evidence);
        connections.appendChild(row);
      });
    }
    node.on("click", (_event, item) => selectNode(item.id));

    const simulation = d3.forceSimulation(nodes)
      .force("link", d3.forceLink(links).id(item => item.id).distance(item => item.relation === "started" ? 85 : 105).strength(0.75))
      .force("charge", d3.forceManyBody().strength(-360))
      .force("center", d3.forceCenter(width / 2, height / 2))
      .force("collision", d3.forceCollide().radius(item => radius(item) + 34).iterations(2))
      .on("tick", () => {
        link.attr("x1", item => item.source.x).attr("y1", item => item.source.y)
          .attr("x2", item => item.target.x).attr("y2", item => item.target.y);
        edgeLabel.attr("x", item => (item.source.x + item.target.x) / 2)
          .attr("y", item => (item.source.y + item.target.y) / 2 - 6);
        node.attr("transform", item => `translate(${item.x},${item.y})`);
      });
    node.call(d3.drag()
      .on("start", (event, item) => {
        if (!event.active) simulation.alphaTarget(0.2).restart();
        item.fx = item.x;
        item.fy = item.y;
      })
      .on("drag", (event, item) => {
        item.fx = event.x;
        item.fy = event.y;
      })
      .on("end", (event, item) => {
        if (!event.active) simulation.alphaTarget(0);
        item.fx = null;
        item.fy = null;
      }));
    svg.call(d3.zoom().scaleExtent([0.35, 4]).on("zoom", event => scene.attr("transform", event.transform)));
    selectNode(graph.current_project_id || nodes[0]?.id);
  </script>
</body>
</html>
"""
