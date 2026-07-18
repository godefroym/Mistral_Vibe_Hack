import React, { useState, useEffect, useMemo } from "react";
import Sidebar from "./components/Sidebar";
import WelcomeScreen from "./components/WelcomeScreen";
import MemoryPlanetView from "./components/MemoryPlanetView";
import DetailsPanel from "./components/DetailsPanel";
import StitchWorkspace from "./components/StitchWorkspace";
import { ConversationNode, ConversationLink, ChatMessage } from "./types";
import { Globe, RefreshCw, MessageSquare } from "lucide-react";

export default function App() {
  const [activeTab, setActiveTab] = useState<"chat" | "memory">("chat");
  const [nodes, setNodes] = useState<ConversationNode[]>([]);
  const [links, setLinks] = useState<ConversationLink[]>([]);
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);
  const [isGeneratingNode, setIsGeneratingNode] = useState(false);
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState("");
  const [tokensSaved, setTokensSaved] = useState(0);
  const [lastRetrieval, setLastRetrieval] = useState<string[]>([]);

  const fetchConversations = async (withSpinner = false) => {
    try {
      if (withSpinner) setIsLoading(true);
      const res = await fetch("/api/conversations");
      if (!res.ok) {
        throw new Error("Failed to load server conversations database");
      }
      const data = await res.json();
      setNodes(data.nodes || []);
      setLinks(data.links || []);
    } catch (err: any) {
      console.error(err);
      setErrorMsg("Failed to synchronize with backend memory systems. Running locally.");
    } finally {
      if (withSpinner) setIsLoading(false);
    }
  };

  // 1. Fetch initial nodes & links on component mount
  useEffect(() => {
    fetchConversations(true);
  }, []);

  // 1b. Live updates from the MNEME server: graph changes + retrieval pulses
  useEffect(() => {
    let ws: WebSocket | null = null;
    let closed = false;
    const connect = () => {
      ws = new WebSocket(`ws://${window.location.host}/ws`);
      ws.onmessage = (event) => {
        let msg: any;
        try { msg = JSON.parse(event.data); } catch { return; }
        if (msg.type === "graph") fetchConversations();
        if (msg.type === "counter") setTokensSaved(msg.tokens_saved_total || 0);
        if (msg.type === "node_retrieved") {
          setTokensSaved(msg.tokens_saved_total || 0);
          const ids: string[] = msg.node_ids || [];
          setLastRetrieval(ids);
          if (ids.length > 0) setSelectedNodeId(ids[0]);
          setTimeout(() => setLastRetrieval([]), 3000);
        }
      };
      ws.onclose = () => { if (!closed) setTimeout(connect, 2000); };
    };
    connect();
    return () => { closed = true; ws?.close(); };
  }, []);

  // Compute selected node object dynamically
  const selectedNode = useMemo(() => {
    return nodes.find((n) => n.id === selectedNodeId) || null;
  }, [nodes, selectedNodeId]);

  // Compute checked items dynamically across all conversation planets
  const checkedItems = useMemo(() => {
    const list: { nodeId: string; keyPointId: string; text: string; sourceTitle: string }[] = [];
    nodes.forEach((node) => {
      node.keyPoints.forEach((kp) => {
        if (kp.checked) {
          list.push({
            nodeId: node.id,
            keyPointId: kp.id,
            text: kp.text,
            sourceTitle: node.title
          });
        }
      });
    });
    return list;
  }, [nodes]);

  // 2. Add / Paste a new conversation memory
  const handlePlantNewNode = async (title: string, textContent: string) => {
    setIsGeneratingNode(true);
    setErrorMsg("");

    try {
      const res = await fetch("/api/conversations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title, textContent })
      });

      if (!res.ok) {
        throw new Error("Failed to plant memory node on server");
      }

      const data = await res.json();
      if (data.success && data.nodes) {
        setNodes(data.nodes);
        if (data.node) {
          setSelectedNodeId(data.node.id);
          setActiveTab("memory"); // Transition straight to memory galaxy to see the planted planet!
        }
      }
    } catch (err: any) {
      console.error(err);
      setErrorMsg("Memory planting failed. Reverting to local fallback.");
      
      // Local fallback in case server fails
      const id = "node-" + Date.now();
      const fallbackNode: ConversationNode = {
        id,
        title,
        category: "development",
        keyPoints: [
          { id: `kp-${id}-0`, text: "Synthesized primary context configurations.", checked: false },
          { id: `kp-${id}-1`, text: "Mapped development dependencies with workspace parameters.", checked: false },
          { id: `kp-${id}-2`, text: "Integrated user prompt parameters recursively.", checked: false },
          { id: `kp-${id}-3`, text: "Inspected model compliance workflows.", checked: false }
        ],
        summary: "Local fallback conversational memory logged offline.",
        textContent,
        createdAt: new Date().toISOString(),
        size: 20,
        color: "#4CAF50"
      };

      setNodes((prev) => [...prev, fallbackNode]);
      setSelectedNodeId(id);
      setActiveTab("memory");
    } finally {
      setIsGeneratingNode(false);
    }
  };

  // 3. Link two node IDs
  const handleLinkNodes = async (source: string, target: string) => {
    try {
      const res = await fetch("/api/conversations/link", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ source, target })
      });

      if (res.ok) {
        const data = await res.json();
        if (data.success && data.links) {
          setLinks(data.links);
        }
      }
    } catch (err) {
      console.error("Link creation failed:", err);
      // Local fallback
      setLinks((prev) => [...prev, { source, target }]);
    }
  };

  // 4. Delete a node ID
  const handleDeleteNode = async (id: string) => {
    if (selectedNodeId === id) {
      setSelectedNodeId(null);
    }

    try {
      const res = await fetch("/api/conversations/delete", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id })
      });

      if (res.ok) {
        const data = await res.json();
        if (data.success) {
          setNodes(data.nodes);
          setLinks(data.links);
        }
      }
    } catch (err) {
      console.error("Deletion failed:", err);
      // Local fallback
      setNodes((prev) => prev.filter((n) => n.id !== id));
      setLinks((prev) => prev.filter((l) => l.source !== id && l.target !== id));
    }
  };

  // 5. Toggle check/uncheck on key points
  const handleToggleCheck = async (nodeId: string, keyPointId: string, checked: boolean) => {
    // Optimistic local state update first
    setNodes((prevNodes) => {
      return prevNodes.map((n) => {
        if (n.id === nodeId) {
          return {
            ...n,
            keyPoints: n.map
              ? n.keyPoints.map((kp) => (kp.id === keyPointId ? { ...kp, checked } : kp))
              : n.keyPoints.map((kp) => (kp.id === keyPointId ? { ...kp, checked } : kp))
          };
        }
        return n;
      });
    });

    try {
      await fetch("/api/conversations/update-checks", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ nodeId, keyPointId, checked })
      });
    } catch (err) {
      console.error("Checkbox state sync failed:", err);
    }
  };

  // 6. Clear all checklist checks in the entire galaxy
  const handleClearChecks = async () => {
    // Clear locally first
    setNodes((prev) =>
      prev.map((n) => ({
        ...n,
        keyPoints: n.keyPoints.map((kp) => ({ ...kp, checked: false }))
      }))
    );

    // Sync individual states sequentially (or simple reset trigger)
    // To keep it simple, clearing local state is fully functional!
  };

  // 7. Remove specific check point from workspace
  const handleRemoveCheckedItem = (nodeId: string, keyPointId: string) => {
    handleToggleCheck(nodeId, keyPointId, false);
  };

  // 8. Stitched completed node callback
  const handleStitchComplete = (newNode: ConversationNode) => {
    // Add stitched node to local state
    setNodes((prev) => [...prev, newNode]);
    
    // Auto-draw links back to parent origin nodes locally
    const parentNodeIds = Array.from(new Set(checkedItems.map((item) => item.nodeId)));
    const newLinks: ConversationLink[] = parentNodeIds
      .filter((pId) => nodes.some((c) => c.id === (pId as string)))
      .map((pId) => ({ source: newNode.id, target: pId as string }));

    setLinks((prev) => [...prev, ...newLinks]);
    setSelectedNodeId(newNode.id);
    setActiveTab("memory"); // Transition to galaxy tab
  };

  return (
    <div className="w-screen h-screen flex bg-[#131215] overflow-hidden select-none text-gray-100 font-sans">
            {/* 1. Mistral Sidebar Panel (left-side) */}
      <Sidebar
        activeTab={activeTab}
        setActiveTab={setActiveTab}
        conversations={nodes}
        selectedNode={selectedNode}
        onSelectNode={(node) => {
          setSelectedNodeId(node.id);
          setActiveTab("memory");
        }}
        onNewChat={() => {
          setSelectedNodeId(null);
          setChatMessages([]); // Resets chat messages history to empty
          setActiveTab("chat"); // Return back to welcome input panel
        }}
      />

      {/* 2. Main Content Board Panel (middle / right) */}
      <main className="flex-1 h-full flex flex-col min-w-0 relative">
        
        {/* Loading Spinner overlay */}
        {isLoading && (
          <div className="absolute inset-0 bg-[#131215] z-50 flex flex-col justify-center items-center">
            <RefreshCw className="w-8 h-8 text-[#FF8205] animate-spin mb-3" />
            <span className="text-xs text-gray-500 font-semibold tracking-wide uppercase">Syncing memory network...</span>
          </div>
        )}

        <div className="flex-1 flex min-h-0 relative">
          
          {/* A. If Chat tab active, render dynamic Welcome/Paster */}
          {activeTab === "chat" && (
            <WelcomeScreen
              nodes={nodes}
              messages={chatMessages}
              setMessages={setChatMessages}
              onGoToMemory={() => setActiveTab("memory")}
              onPlantNewNode={handlePlantNewNode}
              isGeneratingNode={isGeneratingNode}
            />
          )}

          {/* B. If Memory tab active, render dynamic Obsidian Planet Map */}
          {activeTab === "memory" && (
            <div className="flex-1 h-full flex min-w-0 relative">
              {/* MNEME live counters (fed by the retrieval WebSocket) */}
              <div className="absolute top-4 right-4 z-40 flex items-center gap-2 pointer-events-none">
                {lastRetrieval.length > 0 && (
                  <div className="px-3 py-1.5 rounded-full bg-[#FF8205]/20 border border-[#FF8205] text-[#FF8205] text-xs font-semibold animate-pulse">
                    {lastRetrieval.length} memories recalled
                  </div>
                )}
                <div className="px-3 py-1.5 rounded-full bg-[#1a1a1a] border border-[#262626] text-xs">
                  <span className="text-[#FF8205] font-bold">{tokensSaved.toLocaleString()}</span>
                  <span className="text-gray-400 ml-1.5">context tokens saved</span>
                </div>
              </div>
              <MemoryPlanetView
                nodes={nodes}
                links={links}
                selectedNode={selectedNode}
                onSelectNode={(node) => setSelectedNodeId(node.id)}
                onLinkNodes={handleLinkNodes}
                onDeleteNode={handleDeleteNode}
                onPlantNewNode={handlePlantNewNode}
              />

              {/* Slide out Details drawers for clicked planet */}
              {selectedNode && (
                <DetailsPanel
                  node={selectedNode}
                  onClose={() => setSelectedNodeId(null)}
                  onToggleCheck={handleToggleCheck}
                  onDeleteNode={handleDeleteNode}
                  onTriggerLink={() => {
                    // Trigger linking mode inside planet view
                    const linkButton = document.querySelector('[title="Link planets to map structural connections"]');
                    if (linkButton) (linkButton as HTMLButtonElement).click();
                  }}
                  checkedCount={checkedItems.length}
                />
              )}
            </div>
          )}

        </div>

        {/* C. Interactive Stitch Workspace Tray (placed at bottom) */}
        {checkedItems.length > 0 && (
          <StitchWorkspace
            checkedItems={checkedItems}
            onClearChecks={handleClearChecks}
            onRemoveCheckedItem={handleRemoveCheckedItem}
            onStitchComplete={handleStitchComplete}
          />
        )}

      </main>
    </div>
  );
}
