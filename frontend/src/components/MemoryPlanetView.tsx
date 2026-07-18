import React, { useEffect, useRef, useState, useMemo } from "react";
import { 
  ZoomIn, 
  ZoomOut, 
  RefreshCw, 
  Link2, 
  Trash2, 
  Info, 
  Search, 
  Grid, 
  Share2, 
  Sparkles, 
  Compass, 
  Layers 
} from "lucide-react";
import { ConversationNode, ConversationLink } from "../types";

interface MemoryPlanetViewProps {
  nodes: ConversationNode[];
  links: ConversationLink[];
  selectedNode: ConversationNode | null;
  onSelectNode: (node: ConversationNode) => void;
  onLinkNodes: (sourceId: string, targetId: string) => void;
  onDeleteNode: (id: string) => void;
  onPlantNewNode: (title: string, text: string) => void;
}

const SITTING_CAT = [
  [0,0,0,0,0,0,0,0,0,0,0,0],
  [0,1,1,0,0,0,0,0,0,1,1,0],
  [0,1,4,1,0,0,0,0,1,4,1,0],
  [1,1,1,1,1,1,1,1,1,1,1,1],
  [1,1,1,1,1,1,1,1,1,1,1,1],
  [1,3,1,1,1,4,1,1,1,3,1,1],
  [1,1,1,1,2,2,2,1,1,1,1,1],
  [0,1,1,1,5,1,5,1,1,1,1,0],
  [0,0,1,1,1,1,1,1,1,1,0,0],
  [0,1,1,2,2,1,1,2,2,1,1,0],
  [0,1,1,1,1,1,1,1,1,1,1,0],
  [0,0,1,1,0,0,0,0,1,1,0,0],
];

const SLEEPING_CAT = [
  [0,0,0,0,0,0,0,0,0,0,0,0],
  [0,0,0,0,0,0,0,0,0,0,0,0],
  [0,0,0,1,1,0,0,1,1,0,0,0],
  [0,0,1,1,4,1,1,4,1,1,0,0],
  [0,1,1,1,1,1,1,1,1,1,1,0],
  [0,1,1,3,1,1,1,1,3,1,1,0],
  [0,1,1,1,1,4,1,1,1,1,1,0],
  [0,0,1,1,1,2,2,1,1,1,0,0],
  [0,1,1,1,1,1,1,1,1,1,1,0],
  [1,1,1,1,1,1,1,1,1,1,1,1],
  [0,1,1,1,1,1,1,1,1,1,1,0],
  [0,0,0,0,0,0,0,0,0,0,0,0],
];

const PLAYING_CAT = [
  [0,1,0,0,0,0,0,0,0,1,0,0],
  [1,4,1,0,0,0,0,0,1,4,1,0],
  [1,1,1,1,1,1,1,1,1,1,1,1],
  [1,3,1,1,1,4,1,1,1,3,1,1],
  [1,1,1,1,2,2,2,1,1,1,1,1],
  [0,1,1,1,1,1,1,1,1,1,1,0],
  [0,1,1,2,2,1,1,2,2,1,1,0],
  [1,1,1,1,1,1,1,1,1,1,1,1],
  [0,1,1,1,1,1,1,1,1,1,1,0],
  [0,0,1,1,0,0,0,0,1,1,0,0],
  [0,0,1,1,0,0,0,0,1,1,0,0],
  [0,0,0,0,0,0,0,0,0,1,1,0],
];

export default function MemoryPlanetView({
  nodes,
  links,
  selectedNode,
  onSelectNode,
  onLinkNodes,
  onDeleteNode,
  onPlantNewNode
}: MemoryPlanetViewProps) {
  // Graph visual state
  const [simNodes, setSimNodes] = useState<ConversationNode[]>([]);
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [isPanning, setIsPanning] = useState(false);
  const [panStart, setPanStart] = useState({ x: 0, y: 0 });
  
  // Link state
  const [linkSourceId, setLinkSourceId] = useState<string | null>(null);
  const [isLinking, setIsLinking] = useState(false);
  
  // Drag state
  const [draggedNodeId, setDraggedNodeId] = useState<string | null>(null);
  const [dragOffset, setDragOffset] = useState({ x: 0, y: 0 });

  // Filtering
  const [filterQuery, setFilterQuery] = useState("");
  const [filterCategory, setFilterCategory] = useState<string>("all");

  const containerRef = useRef<HTMLDivElement>(null);
  const requestRef = useRef<number | null>(null);

  // Initialize and preserve node coordinates across updates
  useEffect(() => {
    const width = containerRef.current?.clientWidth || 800;
    const height = containerRef.current?.clientHeight || 600;

    setSimNodes((prevSimNodes) => {
      return nodes.map((node) => {
        const existing = prevSimNodes.find((n) => n.id === node.id);
        if (existing) {
          // Keep current positions and checklist states from fresh nodes array
          return {
            ...node,
            x: existing.x,
            y: existing.y,
            vx: existing.vx,
            vy: existing.vy
          };
        } else {
          // Distribute new nodes in a circular formation near the center
          const angle = Math.random() * Math.PI * 2;
          const radius = 80 + Math.random() * 120;
          return {
            ...node,
            x: width / 2 + Math.cos(angle) * radius,
            y: height / 2 + Math.sin(angle) * radius,
            vx: 0,
            vy: 0
          };
        }
      });
    });
  }, [nodes]);

  // Run self-contained dynamic spring-force layout tick
  useEffect(() => {
    const tick = () => {
      setSimNodes((currentNodes) => {
        if (currentNodes.length === 0) return currentNodes;

        const width = containerRef.current?.clientWidth || 800;
        const height = containerRef.current?.clientHeight || 600;
        const centerX = width / 2;
        const centerY = height / 2;

        // Copy positions to calculate force accumulation safely
        const nextNodes = currentNodes.map((n) => ({ ...n, vx: n.vx || 0, vy: n.vy || 0 }));

        // 1. Repulsion force between all planets (anti-collision)
        for (let i = 0; i < nextNodes.length; i++) {
          const n1 = nextNodes[i];
          if (n1.id === draggedNodeId) continue; // Don't push dragged node away

          for (let j = i + 1; j < nextNodes.length; j++) {
            const n2 = nextNodes[j];
            const dx = (n2.x || 0) - (n1.x || 0);
            const dy = (n2.y || 0) - (n1.y || 0);
            const distSq = dx * dx + dy * dy || 1;
            const dist = Math.sqrt(distSq);

            // Minimum separation threshold based on planet sizes
            const minDist = (n1.size + n2.size) * 2.8;
            if (dist < minDist) {
              const force = (minDist - dist) * 0.08;
              const fx = (dx / dist) * force;
              const fy = (dy / dist) * force;

              if (n1.id !== draggedNodeId) {
                n1.vx -= fx;
                n1.vy -= fy;
              }
              if (n2.id !== draggedNodeId) {
                n2.vx += fx;
                n2.vy += fy;
              }
            } else {
              // Standard coulomb-style repulsion for spread
              const force = 120 / distSq;
              const fx = (dx / dist) * force;
              const fy = (dy / dist) * force;

              n1.vx -= fx;
              n1.vy -= fy;
              n2.vx += fx;
              n2.vy += fy;
            }
          }
        }

        // 2. Attraction forces (links/springs) pulling connected planets together
        links.forEach((link) => {
          // Note: link source/target could be objects or string IDs
          const sId = typeof link.source === "object" ? (link.source as any).id : link.source;
          const tId = typeof link.target === "object" ? (link.target as any).id : link.target;

          const sNode = nextNodes.find((n) => n.id === sId);
          const tNode = nextNodes.find((n) => n.id === tId);

          if (sNode && tNode) {
            const dx = (tNode.x || 0) - (sNode.x || 0);
            const dy = (tNode.y || 0) - (sNode.y || 0);
            const dist = Math.sqrt(dx * dx + dy * dy) || 1;

            // Rest length of spring
            const restLength = 130;
            const k = 0.015; // Spring constant
            const force = (dist - restLength) * k;

            const fx = (dx / dist) * force;
            const fy = (dy / dist) * force;

            if (sNode.id !== draggedNodeId) {
              sNode.vx += fx;
              sNode.vy += fy;
            }
            if (tNode.id !== draggedNodeId) {
              tNode.vx -= fx;
              tNode.vy -= fy;
            }
          }
        });

        // 3. Gravity pulling all nodes slightly towards center
        nextNodes.forEach((node) => {
          if (node.id === draggedNodeId) return;

          const dx = centerX - (node.x || 0);
          const dy = centerY - (node.y || 0);
          const dist = Math.sqrt(dx * dx + dy * dy) || 1;
          
          node.vx += dx * 0.0012;
          node.vy += dy * 0.0012;

          // Damping/friction to decelerate safely
          node.vx *= 0.82;
          node.vy *= 0.82;

          // Apply velocity changes to positions
          node.x = (node.x || 0) + node.vx;
          node.y = (node.y || 0) + node.vy;

          // Keep nodes inside reasonable boundary constraints
          const padding = 40;
          node.x = Math.max(padding, Math.min(width - padding, node.x));
          node.y = Math.max(padding, Math.min(height - padding, node.y));
        });

        return nextNodes;
      });

      requestRef.current = requestAnimationFrame(tick);
    };

    requestRef.current = requestAnimationFrame(tick);
    return () => {
      if (requestRef.current) cancelAnimationFrame(requestRef.current);
    };
  }, [links, draggedNodeId]);

  // Handle Zoom & Pan via background events
  const handleBgMouseDown = (e: React.MouseEvent<SVGSVGElement>) => {
    // Only pan if we are not clicking a node directly
    if ((e.target as SVGElement).tagName === "svg") {
      setIsPanning(true);
      setPanStart({ x: e.clientX - pan.x, y: e.clientY - pan.y });
    }
  };

  const handleBgMouseMove = (e: React.MouseEvent<SVGSVGElement>) => {
    if (isPanning) {
      setPan({
        x: e.clientX - panStart.x,
        y: e.clientY - panStart.y
      });
    } else if (draggedNodeId) {
      // Handle active node dragging
      const container = containerRef.current;
      if (!container) return;

      const rect = container.getBoundingClientRect();
      const clickX = e.clientX - rect.left;
      const clickY = e.clientY - rect.top;

      // Reverse transform current pan/zoom to find original coordinate grid space
      const graphX = (clickX - pan.x) / zoom;
      const graphY = (clickY - pan.y) / zoom;

      setSimNodes((current) =>
        current.map((node) => {
          if (node.id === draggedNodeId) {
            return {
              ...node,
              x: graphX - dragOffset.x,
              y: graphY - dragOffset.y,
              vx: 0,
              vy: 0
            };
          }
          return node;
        })
      );
    }
  };

  const handleBgMouseUp = () => {
    setIsPanning(false);
    setDraggedNodeId(null);
  };

  const handleZoom = (factor: number) => {
    setZoom((z) => Math.max(0.3, Math.min(3, z * factor)));
  };

  const resetViewport = () => {
    setZoom(1);
    setPan({ x: 0, y: 0 });
    // Randomize positions slightly to kickstart the layout
    const width = containerRef.current?.clientWidth || 800;
    const height = containerRef.current?.clientHeight || 600;
    setSimNodes((current) =>
      current.map((n) => ({
        ...n,
        x: width / 2 + (Math.random() - 0.5) * 180,
        y: height / 2 + (Math.random() - 0.5) * 180,
        vx: 0,
        vy: 0
      }))
    );
  };

  // Node drag trigger
  const handleNodeMouseDown = (e: React.MouseEvent, node: ConversationNode) => {
    e.stopPropagation();
    
    // If linking mode is active, handle link creation instead of dragging
    if (isLinking) {
      if (!linkSourceId) {
        setLinkSourceId(node.id);
      } else if (linkSourceId !== node.id) {
        onLinkNodes(linkSourceId, node.id);
        setLinkSourceId(null);
        setIsLinking(false);
      }
      return;
    }

    const container = containerRef.current;
    if (!container) return;

    const rect = container.getBoundingClientRect();
    const clickX = e.clientX - rect.left;
    const clickY = e.clientY - rect.top;

    // Convert mouse click coordinate to zoom-pan scale coordinate
    const graphX = (clickX - pan.x) / zoom;
    const graphY = (clickY - pan.y) / zoom;

    setDraggedNodeId(node.id);
    setDragOffset({
      x: graphX - (node.x || 0),
      y: graphY - (node.y || 0)
    });

    onSelectNode(node);
  };

  // Start Link Mode
  const toggleLinkMode = () => {
    if (isLinking) {
      setIsLinking(false);
      setLinkSourceId(null);
    } else {
      setIsLinking(true);
      // If we already have a selected node, pre-select it as source!
      if (selectedNode) {
        setLinkSourceId(selectedNode.id);
      } else {
        setLinkSourceId(null);
      }
    }
  };

  // Filter nodes based on user search query & category selection
  const filteredNodes = useMemo(() => {
    return simNodes.filter((node) => {
      const matchesQuery = 
        node.title.toLowerCase().includes(filterQuery.toLowerCase()) ||
        node.summary.toLowerCase().includes(filterQuery.toLowerCase());
      const matchesCategory = filterCategory === "all" || node.category === filterCategory;
      return matchesQuery && matchesCategory;
    });
  }, [simNodes, filterQuery, filterCategory]);

  return (
    <div className="flex-1 h-full flex flex-col bg-[#0a0a0a] relative select-none font-sans overflow-hidden">
      
      {/* 1. Header Toolbar (Graph filters, modes, search) */}
      <div className="absolute top-4 left-4 right-4 z-20 flex flex-wrap gap-2 items-center justify-between pointer-events-none">
        
        {/* Search & Category Filter bar */}
        <div className="flex items-center gap-2 bg-[#111111]/90 backdrop-blur border border-[#262626] rounded-xl px-2.5 py-1.5 shadow-xl pointer-events-auto">
          <Search className="w-3.5 h-3.5 text-gray-500" />
          <input
            type="text"
            placeholder="Search Memory Cosmos..."
            value={filterQuery}
            onChange={(e) => setFilterQuery(e.target.value)}
            className="bg-transparent text-xs text-white placeholder-gray-500 focus:outline-none w-36 md:w-48"
          />
          <div className="h-4 w-[1px] bg-gray-800 mx-1" />
          <select
            value={filterCategory}
            onChange={(e) => setFilterCategory(e.target.value)}
            className="bg-transparent text-xs text-gray-400 font-medium focus:outline-none cursor-pointer pr-1"
          >
            <option value="all">All Systems</option>
            <option value="functions">Memory Functions</option>
            <option value="techniques">Recall Techniques</option>
            <option value="reasoning">Reasoning</option>
            <option value="creative">Creative Alignments</option>
            <option value="stitched">Stitched Constellations</option>
          </select>
        </div>

        {/* Action Controls */}
        <div className="flex items-center gap-1.5 bg-[#111111]/90 backdrop-blur border border-[#262626] rounded-xl p-1.5 shadow-xl pointer-events-auto">
          
          {/* Link nodes mode button */}
          <button
            onClick={toggleLinkMode}
            className={`flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold rounded-lg transition-all cursor-pointer ${
              isLinking
                ? "bg-[#FF8205] text-black font-bold shadow"
                : "text-gray-400 hover:text-white hover:bg-[#1a1a1a]"
            }`}
            title="Link planets to map structural connections"
          >
            <Link2 className={`w-3.5 h-3.5 ${isLinking ? "animate-pulse" : ""}`} />
            <span>{isLinking ? (linkSourceId ? "Select Target Planet..." : "Select Origin Planet...") : "Connect Memories"}</span>
          </button>

          <div className="h-5 w-[1px] bg-gray-800 mx-0.5" />

          {/* Zoom & View Adjust buttons */}
          <button
            onClick={() => handleZoom(1.15)}
            className="p-1.5 text-gray-400 hover:text-white hover:bg-[#1a1a1a] rounded-lg cursor-pointer transition-all"
            title="Zoom In"
          >
            <ZoomIn className="w-3.5 h-3.5" />
          </button>
          <button
            onClick={() => handleZoom(0.85)}
            className="p-1.5 text-gray-400 hover:text-white hover:bg-[#1a1a1a] rounded-lg cursor-pointer transition-all"
            title="Zoom Out"
          >
            <ZoomOut className="w-3.5 h-3.5" />
          </button>
          <button
            onClick={resetViewport}
            className="p-1.5 text-gray-400 hover:text-white hover:bg-[#1a1a1a] rounded-lg cursor-pointer transition-all"
            title="Re-gravitize Constellations"
          >
            <RefreshCw className="w-3.5 h-3.5" />
          </button>
        </div>

      </div>

      {/* 2. Constellation Graph Canvas Container */}
      <div 
        ref={containerRef} 
        className="w-full flex-1 relative bg-[#0a0a0a] nebula-bg cursor-grab active:cursor-grabbing"
      >
        <svg
          className="w-full h-full"
          onMouseDown={handleBgMouseDown}
          onMouseMove={handleBgMouseMove}
          onMouseUp={handleBgMouseUp}
          onMouseLeave={handleBgMouseUp}
        >
          {/* SVG Definitions for Gradients, Halos, and Glows */}
          <defs>
            {/* Glow drop-shadow filter */}
            <filter id="glow" x="-30%" y="-30%" width="160%" height="160%">
              <feGaussianBlur stdDeviation="6" result="blur" />
              <feComposite in="SourceGraphic" in2="blur" operator="over" />
            </filter>

            {/* Glowing neon link drop shadow */}
            <filter id="link-glow" x="-20%" y="-20%" width="140%" height="140%">
              <feGaussianBlur stdDeviation="3" result="blur" />
              <feMerge>
                <feMergeNode in="blur" />
                <feMergeNode in="SourceGraphic" />
              </feMerge>
            </filter>
          </defs>

          {/* Embedded Custom Keyframe Animations */}
          <style>{`
            @keyframes cat-bounce {
              0%, 100% { transform: translateY(0) scale(1); }
              50% { transform: translateY(-4px) scale(1.04); }
            }
            @keyframes cat-wiggle {
              0%, 100% { transform: rotate(0deg); }
              25% { transform: rotate(-5deg); }
              75% { transform: rotate(5deg); }
            }
            @keyframes sleep-z {
              0% { transform: translate(0, 0) scale(0.6); opacity: 0; }
              50% { opacity: 0.8; }
              100% { transform: translate(6px, -14px) scale(1.1); opacity: 0; }
            }
            @keyframes spin-slow {
              from { transform: rotate(0deg); }
              to { transform: rotate(360deg); }
            }
            @keyframes dash-flow {
              to {
                stroke-dashoffset: -20;
              }
            }
            .animate-cat-bounce {
              animation: cat-bounce 2s ease-in-out infinite;
            }
            .animate-sleep-z-1 {
              animation: sleep-z 2.4s ease-in-out infinite;
            }
            .animate-sleep-z-2 {
              animation: sleep-z 2.4s ease-in-out infinite;
              animation-delay: 1.2s;
            }
            .animate-spin-slow {
              animation: spin-slow 15s linear infinite;
            }
            .animate-dash-flow {
              animation: dash-flow 1.2s linear infinite;
              stroke-dasharray: 6 4;
            }
          `}</style>

          {/* Transformable Group representing visual space viewport */}
          <g transform={`translate(${pan.x}, ${pan.y}) scale(${zoom})`}>
            
            {/* Draw Memory Links / Connections */}
            {links.map((link, idx) => {
              const sId = typeof link.source === "object" ? (link.source as any).id : link.source;
              const tId = typeof link.target === "object" ? (link.target as any).id : link.target;

              const sNode = simNodes.find((n) => n.id === sId);
              const tNode = simNodes.find((n) => n.id === tId);

              if (!sNode || !tNode) return null;

              // Check if link is connected to the currently selected node
              const isSelectedLink = selectedNode?.id === sId || selectedNode?.id === tId;

              return (
                <line
                  key={`link-${idx}`}
                  x1={sNode.x || 0}
                  y1={sNode.y || 0}
                  x2={tNode.x || 0}
                  y2={tNode.y || 0}
                  stroke={isSelectedLink ? "#FF8205" : "#262626"}
                  strokeWidth={isSelectedLink ? 2.5 : 1.2}
                  strokeDasharray={isSelectedLink ? "6 4" : "none"}
                  filter={isSelectedLink ? "url(#link-glow)" : "none"}
                  className={`transition-all duration-300 ${isSelectedLink ? "animate-dash-flow" : ""}`}
                />
              );
            })}

            {/* Draw Memory Planets / Nodes */}
            {filteredNodes.map((node) => {
              const isSelected = selectedNode?.id === node.id;
              const isOrigin = linkSourceId === node.id;

              // Select correct pixel art matrix based on category
              let catGrid = SITTING_CAT;
              if (node.category === "techniques" || node.category === "reasoning") {
                catGrid = SLEEPING_CAT;
              } else if (node.category === "creative") {
                catGrid = PLAYING_CAT;
              }

              const gridWidth = 12;
              const catSize = node.size * 2.3; // slightly larger than normal circle diameter
              const cellSize = catSize / gridWidth;
              const offset = -catSize / 2;

              return (
                <g
                  key={node.id}
                  transform={`translate(${node.x || 0}, ${node.y || 0})`}
                  onMouseDown={(e) => handleNodeMouseDown(e, node)}
                  className="cursor-pointer group select-none"
                >
                  <g className={`transition-transform duration-200 active:scale-95 ${
                    isSelected ? "animate-cat-bounce" : "hover:scale-105"
                  }`}>
                    {/* Glowing background aura shadow matching node color */}
                    <circle
                      r={node.size * 1.1}
                      fill={node.color}
                      opacity={isSelected ? 0.35 : 0.15}
                      filter="url(#glow)"
                      className="pointer-events-none transition-opacity duration-200 group-hover:opacity-40"
                    />

                    {/* Rotating orbital coordinate ring for selection or special items */}
                    {(isSelected || node.category === "stitched") && (
                      <circle
                        r={node.size + 14}
                        fill="none"
                        stroke={isSelected ? "#FF8205" : node.color}
                        strokeWidth={1}
                        strokeDasharray="4 6"
                        className="animate-spin-slow opacity-60"
                      />
                    )}

                    {/* Render the Pixel-Art Cat */}
                    <g className="transition-transform duration-200 group-hover:rotate-3">
                      {catGrid.map((row, rIdx) => 
                        row.map((cellVal, cIdx) => {
                          if (cellVal === 0) return null;
                          
                          // Color palette matching
                          let fill = node.color; // primary body
                          if (cellVal === 2) fill = "#ffffff"; // belly / muzzle light contrast
                          if (cellVal === 3) fill = "#121115"; // eyes / nose outline
                          if (cellVal === 4) fill = "#ff9bbd"; // pink inner ears / details
                          if (cellVal === 5) fill = "#ffd700"; // gold collar bell

                          return (
                            <rect
                              key={`${rIdx}-${cIdx}`}
                              x={offset + cIdx * cellSize}
                              y={offset + rIdx * cellSize}
                              width={cellSize + 0.15}
                              height={cellSize + 0.15}
                              fill={fill}
                              shapeRendering="crispEdges"
                            />
                          );
                        })
                      )}
                    </g>

                    {/* Sleeping Cat "Z" Floating Particles */}
                    {(node.category === "techniques" || node.category === "reasoning") && (
                      <g className="pointer-events-none">
                        <text
                          x={node.size * 0.75}
                          y={-node.size * 0.7}
                          fill={node.color}
                          fontSize="8px"
                          fontWeight="bold"
                          className="animate-sleep-z-1 font-mono"
                        >
                          z
                        </text>
                        <text
                          x={node.size * 1.1}
                          y={-node.size * 1.1}
                          fill="#ffffff"
                          fontSize="10px"
                          fontWeight="bold"
                          className="animate-sleep-z-2 font-mono"
                        >
                          Z
                        </text>
                      </g>
                    )}

                    {/* Creative Cat Yarn Ball Ornament */}
                    {node.category === "creative" && (
                      <g className="pointer-events-none" transform={`translate(${node.size * 1.0}, ${node.size * 0.6})`}>
                        <circle r={4.5} fill="#ffd700" />
                        {/* Yarn stripes */}
                        <path d="M-2.5 -2.5 L2.5 2.5 M-2.5 2.5 L2.5 -2.5" stroke="#4a3e00" strokeWidth={0.65} />
                      </g>
                    )}

                    {/* Functions Cat Fishbone Snack */}
                    {node.category === "functions" && (
                      <g className="pointer-events-none" transform={`translate(${node.size * 0.95}, ${node.size * 0.55})`}>
                        <line x1={-5} y1={0} x2={5} y2={0} stroke="#9e9e9e" strokeWidth={1} />
                        <line x1={-3} y1={-2.5} x2={-3} y2={2.5} stroke="#9e9e9e" strokeWidth={1} />
                        <line x1={0} y1={-2.5} x2={0} y2={2.5} stroke="#9e9e9e" strokeWidth={1} />
                        <line x1={3} y1={-1.5} x2={3} y2={1.5} stroke="#9e9e9e" strokeWidth={1} />
                        <polygon points="5,0 7,-2 7,2" fill="#9e9e9e" />
                      </g>
                    )}

                    {/* Glowing cyber star/halo on Stitched composite nodes */}
                    {node.category === "stitched" && (
                      <circle
                        cx={node.size - 4}
                        cy={-node.size + 4}
                        r={3}
                        fill="#FFFFFF"
                        filter="url(#glow)"
                        className="animate-pulse"
                      />
                    )}

                    {/* Linking Overlay Identifier */}
                    {isOrigin && (
                      <circle
                        r={node.size + 2}
                        fill="transparent"
                        stroke="#FF8205"
                        strokeWidth={3}
                        className="animate-ping"
                      />
                    )}

                    {/* Planet Labels - highly legible styled caption */}
                    <text
                      y={node.size + 20}
                      textAnchor="middle"
                      fill={isSelected ? "#FFFFFF" : "#9E9E9E"}
                      fontSize="11.5px"
                      fontWeight={isSelected ? "bold" : "500"}
                      className="select-none font-sans filter drop-shadow-[0_1px_2px_rgba(0,0,0,0.8)] pointer-events-none transition-all group-hover:fill-white"
                    >
                      {node.title}
                    </text>
                  </g>
                </g>
              );
            })}

          </g>
        </svg>

        {/* 3. Empty State Guidance Overlay */}
        {simNodes.length === 0 && (
          <div className="absolute inset-0 flex flex-col justify-center items-center text-center p-6 bg-[#0a0a0a]/80 backdrop-blur z-10 font-sans">
            <Compass className="w-12 h-12 text-[#FF8205] mb-4 animate-spin-slow" />
            <h3 className="text-base font-semibold text-white mb-1">Cosmos Empty</h3>
            <p className="text-xs text-gray-500 max-w-xs">
              Plant some dialogue memories from the home page to start generating your Obsidian dynamic galaxy map.
            </p>
          </div>
        )}

        {/* 4. Linking mode instructional banner */}
        {isLinking && (
          <div className="absolute bottom-4 left-4 right-4 z-20 flex justify-center pointer-events-none">
            <div className="bg-[#1e110a] border border-[#FF8205]/40 text-xs px-4 py-2.5 rounded-xl text-white shadow-2xl flex items-center gap-3 animate-bounce pointer-events-auto">
              <span className="w-2 h-2 rounded-full bg-[#FF8205] animate-pulse" />
              <span>
                {linkSourceId 
                  ? "Select another planet to establish the galactic link connection" 
                  : "Click on an origin planet to start linking"}
              </span>
              <button 
                onClick={toggleLinkMode} 
                className="text-[10px] text-gray-400 hover:text-white font-bold bg-[#3a1e11] px-1.5 py-0.5 rounded cursor-pointer"
              >
                Cancel
              </button>
            </div>
          </div>
        )}
      </div>

    </div>
  );
}
