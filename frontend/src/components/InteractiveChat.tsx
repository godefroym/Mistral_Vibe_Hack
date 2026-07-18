import React, { useState, useRef, useEffect } from "react";
import { 
  Send, 
  Layers, 
  X, 
  Database, 
  Check, 
  RotateCcw, 
  Sparkles, 
  Compass, 
  Search,
  BookOpen,
  PlusCircle,
  Brain,
  Mic,
  Plus,
  Beaker,
  ArrowLeft
} from "lucide-react";
import { ConversationNode, ChatMessage } from "../types";

interface InteractiveChatProps {
  nodes: ConversationNode[];
  messages: ChatMessage[];
  setMessages: React.Dispatch<React.SetStateAction<ChatMessage[]>>;
  onGoToMemory: () => void;
}

export default function InteractiveChat({ 
  nodes, 
  messages, 
  setMessages, 
  onGoToMemory 
}: InteractiveChatProps) {
  const [inputText, setInputText] = useState("");
  const [isSending, setIsSending] = useState(false);
  const [showPlanetSelector, setShowPlanetSelector] = useState(false);
  const [selectedNodeIds, setSelectedNodeIds] = useState<string[]>([]);
  const [selectedKeyPointIds, setSelectedKeyPointIds] = useState<Record<string, string[]>>({});
  const [activeNodeDetailId, setActiveNodeDetailId] = useState<string | null>(null);
  const [selectorSearch, setSelectorSearch] = useState("");
  const [showAppsBanner, setShowAppsBanner] = useState(true);
  
  const chatEndRef = useRef<HTMLDivElement>(null);

  // Auto-scroll to bottom of chat
  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, isSending]);

  // Handle send message
  const handleSendMessage = async (e?: React.FormEvent, customText?: string) => {
    if (e) e.preventDefault();
    
    const textToSend = (customText || inputText).trim();
    if (!textToSend || isSending) return;

    setInputText("");

    // Gather selected referenced node objects
    const activeRefNodes = nodes
      .filter(n => selectedNodeIds.includes(n.id))
      .map(n => ({ id: n.id, title: n.title, color: n.color }));

    const newUserMessage: ChatMessage = {
      id: `user-${Date.now()}`,
      role: "user",
      content: textToSend,
      referencedNodes: activeRefNodes,
      timestamp: new Date()
    };

    // Update state synchronously so the UI switches to active chat mode immediately
    setMessages(prev => [...prev, newUserMessage]);
    setIsSending(true);

    // Build standard messages list for backend
    const messageHistory = messages.map(msg => ({
      role: msg.role,
      content: msg.content
    })).concat({ role: "user", content: textToSend });

    // Gather all checked key point IDs across selected nodes
    const allKeyPointIds: string[] = [];
    selectedNodeIds.forEach(nodeId => {
      const kps = selectedKeyPointIds[nodeId] || [];
      allKeyPointIds.push(...kps);
    });

    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          messages: messageHistory,
          referencedNodeIds: selectedNodeIds,
          referencedKeyPointIds: allKeyPointIds
        })
      });

      if (!res.ok) {
        throw new Error("Chat transmission failed");
      }

      const data = await res.json();
      if (data.success && data.reply) {
        setMessages(prev => [...prev, {
          id: `ai-${Date.now()}`,
          role: "assistant",
          content: data.reply,
          timestamp: new Date()
        }]);
      } else {
        throw new Error("Invalid reply structure");
      }
    } catch (err) {
      console.error(err);
      setMessages(prev => [...prev, {
        id: `err-${Date.now()}`,
        role: "assistant",
        content: "⚠️ **Connection Severed**: The quantum link to the Mistral Vibe Core was lost. Please verify your internet connection or API keys.",
        timestamp: new Date()
      }]);
    } finally {
      setIsSending(false);
    }
  };

  // Helper to toggle node selection (and toggle all its key points)
  const toggleNodeSelection = (nodeId: string) => {
    setSelectedNodeIds(prev => {
      const isSelected = prev.includes(nodeId);
      if (isSelected) {
        // Deselect node and its keypoints
        setSelectedKeyPointIds(kpPrev => {
          const updated = { ...kpPrev };
          delete updated[nodeId];
          return updated;
        });
        return prev.filter(id => id !== nodeId);
      } else {
        // Select node and all its keypoints by default
        const targetNode = nodes.find(n => n.id === nodeId);
        if (targetNode) {
          setSelectedKeyPointIds(kpPrev => ({
            ...kpPrev,
            [nodeId]: targetNode.keyPoints.map(kp => kp.id)
          }));
        }
        return [...prev, nodeId];
      }
    });
  };

  // Helper to toggle individual key point selection
  const toggleKeyPointSelection = (nodeId: string, keyPointId: string) => {
    setSelectedKeyPointIds(prev => {
      const currentlySelected = prev[nodeId] || [];
      let newSelected: string[];
      if (currentlySelected.includes(keyPointId)) {
        newSelected = currentlySelected.filter(id => id !== keyPointId);
      } else {
        newSelected = [...currentlySelected, keyPointId];
      }
      
      const updated = { ...prev, [nodeId]: newSelected };
      
      // Sync selectedNodeIds
      if (newSelected.length === 0) {
        delete updated[nodeId];
        setSelectedNodeIds(prevNodes => prevNodes.filter(id => id !== nodeId));
      } else {
        setSelectedNodeIds(prevNodes => prevNodes.includes(nodeId) ? prevNodes : [...prevNodes, nodeId]);
      }
      
      return updated;
    });
  };

  // Helper to clear references
  const clearReferences = () => {
    setSelectedNodeIds([]);
    setSelectedKeyPointIds({});
  };

  // Filtered nodes for the selector
  const filteredNodes = nodes.filter(node => 
    node.title.toLowerCase().includes(selectorSearch.toLowerCase()) ||
    node.summary.toLowerCase().includes(selectorSearch.toLowerCase())
  );

  // Helper to format text with simple custom markdown
  const renderFormattedContent = (content: string) => {
    const lines = content.split("\n");
    return lines.map((line, idx) => {
      // Check for bullet points
      if (line.trim().startsWith("- ") || line.trim().startsWith("* ")) {
        const text = line.trim().substring(2);
        return (
          <li key={idx} className="ml-4 list-disc text-sm leading-relaxed text-gray-300 font-mono mb-1">
            {parseInlineStyles(text)}
          </li>
        );
      }
      // Check for numbered lists
      if (/^\d+\.\s/.test(line.trim())) {
        const match = line.trim().match(/^(\d+)\.\s(.*)/);
        if (match) {
          return (
            <li key={idx} className="ml-4 list-decimal text-sm leading-relaxed text-gray-300 font-mono mb-1">
              {parseInlineStyles(match[2])}
            </li>
          );
        }
      }
      // Standard line
      return (
        <p key={idx} className="text-sm leading-relaxed font-mono mb-2 text-gray-200">
          {parseInlineStyles(line)}
        </p>
      );
    });
  };

  const parseInlineStyles = (text: string) => {
    // Simple bold markdown parsing **text**
    const parts = text.split(/(\*\*.*?\*\*)/g);
    return parts.map((part, i) => {
      if (part.startsWith("**") && part.endsWith("**")) {
        return <strong key={i} className="text-[#FF8205] font-semibold">{part.substring(2, part.length - 2)}</strong>;
      }
      
      // Inline code parsing `code`
      const codeParts = part.split(/(\`.*?\`)/g);
      return codeParts.map((subPart, j) => {
        if (subPart.startsWith("`") && subPart.endsWith("`")) {
          return (
            <code key={j} className="bg-[#1a1a1a] px-1.5 py-0.5 rounded text-xs text-[#00E5FF] font-mono border border-[#262626]">
              {subPart.substring(1, subPart.length - 1)}
            </code>
          );
        }
        return subPart;
      });
    });
  };

  const handleClearChat = () => {
    if (window.confirm("Are you sure you want to clear your current conversation history?")) {
      setMessages([]);
      setSelectedNodeIds([]);
    }
  };

  // 1. Render empty welcome state when there are no messages (exactly like the user's screenshot)
  if (messages.length === 0) {
    return (
      <div className="flex-1 flex flex-col justify-center items-center bg-[#19181c] relative overflow-hidden font-sans text-white h-full px-6 py-12">
        {/* Ambient star gradient */}
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_center,rgba(242,125,38,0.012),transparent_60%)] pointer-events-none" />

        <div className="w-full max-w-xl flex flex-col items-center z-10 animate-in fade-in duration-300">
          
          {/* A. Orange pixel geometric Mistral logo */}
          <div className="mb-6 flex flex-col justify-center items-center select-none">
            <svg viewBox="0 0 120 80" className="w-16 h-12">
              {/* Left leg */}
              <rect x="24" y="16" width="16" height="48" fill="#F35627" rx="1.5" />
              <rect x="40" y="16" width="16" height="16" fill="#F35627" rx="1.5" />
              {/* Middle bridge */}
              <rect x="56" y="32" width="16" height="16" fill="#F35627" rx="1.5" />
              {/* Right leg */}
              <rect x="72" y="16" width="16" height="16" fill="#F35627" rx="1.5" />
              <rect x="88" y="16" width="16" height="48" fill="#F35627" rx="1.5" />
            </svg>
          </div>

          {/* B. Welcome back, 大為 */}
          <h1 className="text-3xl font-semibold tracking-tight text-white mb-6 text-center select-none">
            Welcome back, 大為
          </h1>

          {/* C. Apps connection banner */}
          {showAppsBanner && (
            <div className="w-full bg-[#201f24] border border-[#2d2c32] rounded-xl px-4 py-3.5 mb-5 flex items-center justify-between text-xs text-gray-300 shadow-2xl transition-all">
              <div className="flex items-center gap-2.5">
                <div className="w-5 h-5 rounded-full bg-[#1b2c2a] border border-[#00E5FF]/20 flex items-center justify-center text-[#00E5FF]">
                  <Sparkles className="w-3 h-3 text-[#00E5FF]" />
                </div>
                <span className="text-gray-300 font-sans">Work mode is better with your apps connected</span>
              </div>
              <div className="flex items-center gap-3.5">
                <button className="text-white font-semibold hover:underline cursor-pointer transition-all">Connect</button>
                <button 
                  onClick={() => setShowAppsBanner(false)}
                  className="text-gray-500 hover:text-white transition-colors cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          )}

          {/* D. Beautiful styled search input block */}
          <form onSubmit={handleSendMessage} className="w-full relative flex items-center bg-[#201f24] border border-[#2e2d33] focus-within:border-[#FF8205]/85 focus-within:ring-1 focus-within:ring-[#FF8205]/80 rounded-2xl pl-3 pr-3.5 py-3 shadow-3xl transition-all mb-7">
            <button
              type="button"
              onClick={() => setShowPlanetSelector(!showPlanetSelector)}
              className={`p-1.5 rounded-lg transition-all flex items-center justify-center text-gray-400 hover:text-white hover:bg-white/5 cursor-pointer ${
                showPlanetSelector ? "bg-[#FF8205]/20 text-[#FF8205]" : ""
              }`}
              title="Add memory planet references to active workspace orbit"
            >
              <Plus className="w-4 h-4" />
            </button>

            <input
              type="text"
              value={inputText}
              onChange={(e) => setInputText(e.target.value)}
              placeholder="Type / for quick access"
              disabled={isSending}
              className="flex-1 bg-transparent px-3 text-sm text-white placeholder-gray-500 focus:outline-none"
            />

            <div className="bg-white hover:bg-gray-100 text-black p-1.5 rounded-lg flex items-center justify-center transition-colors cursor-pointer mr-1.5">
              <Mic className="w-3.5 h-3.5 text-black stroke-[2.5]" />
            </div>

            {inputText.trim() && (
              <button
                type="submit"
                disabled={isSending}
                className="p-1.5 bg-[#FF8205] text-black hover:bg-[#ff8c38] rounded-lg cursor-pointer transition-all flex items-center justify-center font-bold"
              >
                <Send className="w-3.5 h-3.5" />
              </button>
            )}
          </form>

          {/* E. Suggested questions */}
          <div className="w-full flex flex-col gap-2">
            <div className="flex items-center justify-between text-[11px] font-sans font-medium tracking-wider text-gray-500 uppercase px-1 select-none">
              <span>Suggested for you</span>
              <button 
                onClick={onGoToMemory}
                className="text-gray-400 hover:text-[#FF8205] transition-colors cursor-pointer normal-case tracking-normal hover:underline font-sans"
              >
                Discover more
              </button>
            </div>

            <div className="space-y-1">
              <button
                onClick={() => handleSendMessage(undefined, "Setup and discover what Work can do")}
                className="w-full flex items-center gap-3.5 px-4 py-3 rounded-xl hover:bg-white/5 transition-all text-left group"
              >
                <Beaker className="w-4 h-4 text-gray-500 group-hover:text-white transition-colors" />
                <span className="text-xs text-gray-400 group-hover:text-white transition-colors font-sans">Setup and discover what Work can do</span>
              </button>

              <button
                onClick={() => handleSendMessage(undefined, "Deep research on the latest AI news")}
                className="w-full flex items-center gap-3.5 px-4 py-3 rounded-xl hover:bg-white/5 transition-all text-left group"
              >
                <Compass className="w-4 h-4 text-gray-500 group-hover:text-white transition-colors" />
                <span className="text-xs text-gray-400 group-hover:text-white transition-colors font-sans">Deep research on the latest AI news</span>
              </button>

              <button
                onClick={() => handleSendMessage(undefined, "Connect your apps for better answers")}
                className="w-full flex items-center gap-3.5 px-4 py-3 rounded-xl hover:bg-white/5 transition-all text-left group"
              >
                <Sparkles className="w-4 h-4 text-gray-500 group-hover:text-white transition-colors" />
                <span className="text-xs text-gray-400 group-hover:text-white transition-colors font-sans">Connect your apps for better answers</span>
              </button>
            </div>
          </div>

        </div>

        {/* Selected Context Planets Bar (glowing orbits) */}
        {selectedNodeIds.length > 0 && (
          <div className="absolute bottom-6 left-6 right-6 flex flex-wrap gap-2 items-center bg-[#201f24] border border-[#2d2c32] rounded-xl px-3.5 py-2">
            <div className="flex items-center gap-1.5 text-[10px] font-mono text-gray-500 uppercase tracking-wider shrink-0 mr-1 select-none">
              <Brain className="w-3.5 h-3.5 text-[#FF8205]" />
              <span>Orbit Context ({selectedNodeIds.length}):</span>
            </div>
            
            <div className="flex flex-wrap gap-1.5 flex-1 min-w-0">
              {nodes
                .filter((node) => selectedNodeIds.includes(node.id))
                .map((node) => (
                  <span 
                    key={node.id}
                    className="inline-flex items-center gap-1.5 bg-[#151518] border border-[#FF8205]/30 text-white font-mono text-[10px] pl-2 pr-1.5 py-0.5 rounded-md hover:bg-red-950/20 hover:border-red-900/40 cursor-pointer transition-colors"
                    onClick={() => toggleNodeSelection(node.id)}
                    title="Click to remove reference"
                  >
                    <span className="w-1.5 h-1.5 rounded-full" style={{ backgroundColor: node.color }} />
                    <span className="truncate max-w-[120px]">
                      {node.title} ({(selectedKeyPointIds[node.id] || []).length}/{node.keyPoints.length})
                    </span>
                    <X className="w-3 h-3 text-gray-500 hover:text-white" />
                  </span>
                ))}
            </div>

            <button 
              onClick={clearReferences}
              className="text-[10px] text-gray-500 hover:text-white font-mono font-bold hover:underline cursor-pointer transition-all uppercase shrink-0"
            >
              Clear All
            </button>
          </div>
        )}

        {/* Floating Reference Drawer/Selector Panel inside welcome area */}
        {showPlanetSelector && (
          <div className="absolute bottom-24 left-6 z-30 w-80 max-h-80 bg-[#121115] border border-[#28272d] rounded-2xl shadow-[0_10px_40px_rgba(0,0,0,0.85)] flex flex-col overflow-hidden animate-in fade-in slide-in-from-bottom-4 duration-200">
            {activeNodeDetailId ? (() => {
              const activeNode = nodes.find(n => n.id === activeNodeDetailId);
              return (
                <>
                  <div className="px-3 py-2.5 border-b border-[#28272d] flex items-center justify-between bg-[#1b1a1f]">
                    <button 
                      onClick={() => setActiveNodeDetailId(null)}
                      className="text-xs text-gray-400 hover:text-white flex items-center gap-1 font-mono hover:underline bg-transparent border-0 cursor-pointer"
                    >
                      <ArrowLeft className="w-3.5 h-3.5" />
                      <span>Back</span>
                    </button>
                    <div className="flex-1 truncate mx-2 text-right">
                      <span className="text-xs font-bold text-white truncate inline-block max-w-[120px]">{activeNode?.title}</span>
                    </div>
                  </div>
                  <div className="flex-1 overflow-y-auto p-2 space-y-1 bg-[#121115]">
                    {activeNode?.keyPoints.map((kp) => {
                      const isKpSelected = (selectedKeyPointIds[activeNode.id] || []).includes(kp.id);
                      return (
                        <div
                          key={kp.id}
                          onClick={() => toggleKeyPointSelection(activeNode.id, kp.id)}
                          className={`flex items-start gap-2 p-2 rounded-lg border text-left cursor-pointer transition-all ${
                            isKpSelected 
                              ? "bg-[#251912] border-[#FF8205]/30 text-white shadow-sm" 
                              : "bg-[#161519] border-[#252429] hover:bg-white/5 text-gray-300"
                          }`}
                        >
                          <div className="flex-1 min-w-0">
                            <p className="text-[11px] font-mono leading-relaxed">{kp.text}</p>
                          </div>
                          <div className={`w-3.5 h-3.5 rounded border shrink-0 flex items-center justify-center transition-colors ${
                            isKpSelected 
                              ? "bg-[#FF8205] border-[#FF8205] text-black" 
                              : "border-[#333]"
                          }`}>
                            {isKpSelected && <Check className="w-2.5 h-2.5 stroke-[3]" />}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                  <div className="px-3 py-2 bg-[#1b1a1f] border-t border-[#28272d] flex items-center justify-between text-[10px] font-mono text-gray-500">
                    <button
                      onClick={() => {
                        if (!activeNode) return;
                        const currentSelected = selectedKeyPointIds[activeNode.id] || [];
                        const allIds = activeNode.keyPoints.map(kp => kp.id);
                        if (currentSelected.length === allIds.length) {
                          setSelectedKeyPointIds(prev => {
                            const updated = { ...prev };
                            delete updated[activeNode.id];
                            return updated;
                          });
                          setSelectedNodeIds(prev => prev.filter(id => id !== activeNode.id));
                        } else {
                          setSelectedKeyPointIds(prev => ({
                            ...prev,
                            [activeNode.id]: allIds
                          }));
                          setSelectedNodeIds(prev => prev.includes(activeNode.id) ? prev : [...prev, activeNode.id]);
                        }
                      }}
                      className="hover:text-white transition-colors hover:underline font-bold bg-transparent border-0 cursor-pointer"
                    >
                      {(selectedKeyPointIds[activeNode?.id || ""] || []).length === (activeNode?.keyPoints.length || 0) ? "None" : "All"}
                    </button>
                    <button
                      onClick={() => setActiveNodeDetailId(null)}
                      className="text-[#FF8205] hover:underline font-bold uppercase tracking-wider bg-transparent border-0 cursor-pointer"
                    >
                      Confirm
                    </button>
                  </div>
                </>
              );
            })() : (
              <>
                <div className="px-3 py-2.5 border-b border-[#28272d] flex items-center justify-between bg-[#1b1a1f]">
                  <div className="flex items-center gap-1.5">
                    <Brain className="w-3.5 h-3.5 text-[#FF8205]" />
                    <span className="text-[10px] font-bold tracking-wide uppercase text-white font-mono">Select Memory Planets</span>
                  </div>
                  <button 
                    onClick={() => setShowPlanetSelector(false)}
                    className="text-gray-500 hover:text-white transition-colors bg-transparent border-0 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
                <div className="flex-1 overflow-y-auto p-1.5 space-y-1 bg-[#121115]">
                  {nodes.map((node) => {
                    const isSelected = selectedNodeIds.includes(node.id);
                    return (
                      <div
                        key={node.id}
                        className={`flex items-center justify-between p-2 rounded-lg cursor-pointer transition-all border group ${
                          isSelected 
                            ? "bg-[#251912] border-[#FF8205]/30 text-white" 
                            : "bg-[#161519] border-transparent hover:bg-white/5 text-gray-300"
                        }`}
                      >
                        {/* Click body to view keyPoints details list */}
                        <div 
                          onClick={() => setActiveNodeDetailId(node.id)}
                          className="flex-1 min-w-0 pr-1 py-0.5 truncate flex items-center gap-1.5"
                          title="Click to view detailed takeaways checklist"
                        >
                          <span className="w-1.5 h-1.5 rounded-full shrink-0" style={{ backgroundColor: node.color }} />
                          <span className="text-xs truncate group-hover:text-[#FF8205] transition-colors">{node.title}</span>
                          <span className="text-[9px] text-gray-500 font-mono">
                            ({(selectedKeyPointIds[node.id] || []).length}/{node.keyPoints.length})
                          </span>
                        </div>
                        {/* Click checkbox on right to toggle entire node */}
                        <div
                          onClick={(e) => {
                            e.stopPropagation();
                            toggleNodeSelection(node.id);
                          }}
                          className={`w-4 h-4 rounded border shrink-0 flex items-center justify-center transition-all ${
                            isSelected 
                              ? "bg-[#FF8205] border-[#FF8205] text-black" 
                              : "border-[#444] hover:border-gray-500"
                          }`}
                          title="Toggle all items"
                        >
                          {isSelected && <Check className="w-2.5 h-2.5 stroke-[3]" />}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </>
            )}
          </div>
        )}
      </div>
    );
  }

  // 2. Active Chat Dialogue Workspace layout
  return (
    <div className="flex-1 flex flex-col bg-[#0a0a0a] relative overflow-hidden font-sans text-white h-full">
      {/* Background ambient stars decoration */}
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_center,rgba(242,125,38,0.015),transparent_60%)] pointer-events-none" />

      {/* Header Toolbar */}
      <header className="px-6 py-4 border-b border-[#262626] flex items-center justify-between z-10 bg-[#0d0d0d]/80 backdrop-blur shrink-0">
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 rounded-lg bg-[#1e110a] border border-[#FF8205]/40 flex items-center justify-center text-[#FF8205]">
            <Brain className="w-4 h-4 animate-pulse" />
          </div>
          <div>
            <h2 className="text-sm font-semibold tracking-tight text-white flex items-center gap-1.5">
              Mistral Vibe Chat 
              <span className="text-[10px] bg-[#1a1a1a] text-gray-400 font-mono font-normal px-1.5 py-0.5 rounded">Active Core</span>
            </h2>
            <p className="text-[11px] text-gray-500 font-mono">Dynamic long-term dialogue synthesis</p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button 
            onClick={handleClearChat}
            className="p-1.5 text-gray-500 hover:text-white hover:bg-[#1a1a1a] rounded-lg cursor-pointer transition-all flex items-center gap-1 text-xs font-mono"
            title="Reset active timeline"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Clear
          </button>
          
          <button 
            onClick={onGoToMemory}
            className="px-3 py-1.5 bg-[#1a1a1a] border border-[#262626] hover:border-[#FF8205]/50 text-xs font-semibold rounded-lg text-gray-300 hover:text-white transition-all flex items-center gap-1.5 cursor-pointer"
          >
            <Compass className="w-3.5 h-3.5 text-[#FF8205]" />
            Galaxy Map
          </button>
        </div>
      </header>

      {/* Messages Container */}
      <div className="flex-1 overflow-y-auto px-6 py-6 space-y-6 z-10 flex flex-col">
        {messages.map((msg) => {
          const isAi = msg.role === "assistant";
          return (
            <div 
              key={msg.id} 
              className={`flex gap-4 max-w-4xl ${isAi ? "self-start pr-8 animate-in fade-in slide-in-from-left-2 duration-200" : "self-end pl-8 flex-row-reverse animate-in fade-in slide-in-from-right-2 duration-200"}`}
            >
              {/* Avatar */}
              <div className={`w-8 h-8 rounded-lg shrink-0 flex items-center justify-center text-xs font-bold font-mono ${
                isAi 
                  ? "bg-[#1e110a] border border-[#FF8205]/40 text-[#FF8205]" 
                  : "bg-[#1a1a1a] border border-[#262626] text-[#A259FF]"
              }`}>
                {isAi ? "M" : "U"}
              </div>

              {/* Bubble Body */}
              <div className="space-y-1.5">
                <div className={`rounded-2xl p-4 shadow-xl border ${
                  isAi 
                    ? "bg-[#111111]/80 border-[#262626] text-gray-200" 
                    : "bg-[#1e110a]/60 border-[#FF8205]/30 text-white"
                }`}>
                  <div className="select-text">
                    {renderFormattedContent(msg.content)}
                  </div>

                  {/* Render referenced nodes attached to this message */}
                  {msg.referencedNodes && msg.referencedNodes.length > 0 && (
                    <div className="mt-3 pt-2 border-t border-[#262626] flex flex-wrap gap-1.5 items-center">
                      <span className="text-[9px] text-gray-500 font-mono uppercase tracking-wider">Context Injected:</span>
                      {msg.referencedNodes.map((node) => (
                        <span 
                          key={node.id} 
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-mono font-medium border bg-[#151515] text-gray-300"
                          style={{ borderColor: `${node.color}30` }}
                        >
                          <span className="w-1.5 h-1.5 rounded-full" style={{ backgroundColor: node.color }} />
                          {node.title}
                        </span>
                      ))}
                    </div>
                  )}
                </div>

                {/* Timestamp */}
                <span className={`text-[9px] text-gray-600 font-mono block ${isAi ? "text-left" : "text-right"}`}>
                  {msg.timestamp.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                </span>
              </div>
            </div>
          );
        })}

        {/* Typing Loader */}
        {isSending && (
          <div className="flex gap-4 self-start max-w-xl animate-pulse">
            <div className="w-8 h-8 rounded-lg bg-[#1e110a] border border-[#FF8205]/40 flex items-center justify-center text-xs text-[#FF8205] font-mono">
              M
            </div>
            <div className="bg-[#111111]/80 border border-[#262626] rounded-2xl p-4 shadow-xl flex items-center gap-2">
              <span className="w-1.5 h-1.5 bg-[#FF8205] rounded-full animate-bounce" style={{ animationDelay: "0ms" }} />
              <span className="w-1.5 h-1.5 bg-[#FF8205] rounded-full animate-bounce" style={{ animationDelay: "150ms" }} />
              <span className="w-1.5 h-1.5 bg-[#FF8205] rounded-full animate-bounce" style={{ animationDelay: "300ms" }} />
              <span className="text-xs text-gray-500 font-mono ml-1.5">Mistral Vibe is recalling...</span>
            </div>
          </div>
        )}

        <div ref={chatEndRef} />
      </div>

      {/* Bottom Input and Reference Controls Panel */}
      <div className="px-6 py-4 border-t border-[#262626] bg-[#0d0d0d] z-10 shrink-0">
        
        {/* Selected Context Planets Bar (glowing orbits) */}
        {selectedNodeIds.length > 0 && (
          <div className="mb-3.5 flex flex-wrap gap-2 items-center bg-[#111111] border border-[#262626] rounded-xl px-3.5 py-2">
            <div className="flex items-center gap-1.5 text-[10px] font-mono text-gray-500 uppercase tracking-wider shrink-0 mr-1">
              <Brain className="w-3.5 h-3.5 text-[#FF8205]" />
              <span>Orbit Context ({selectedNodeIds.length}):</span>
            </div>
            
            <div className="flex flex-wrap gap-1.5 flex-1 min-w-0">
              {nodes
                .filter((node) => selectedNodeIds.includes(node.id))
                .map((node) => (
                  <span 
                    key={node.id}
                    className="inline-flex items-center gap-1.5 bg-[#1a1a1a] border border-[#FF8205]/30 text-white font-mono text-[10.5px] pl-2 pr-1.5 py-0.5 rounded-md hover:bg-red-950/20 hover:border-red-900/40 cursor-pointer transition-colors"
                    onClick={() => toggleNodeSelection(node.id)}
                    title="Click to remove reference"
                  >
                    <span className="w-1.5 h-1.5 rounded-full" style={{ backgroundColor: node.color }} />
                    <span className="truncate max-w-[140px]">
                      {node.title} ({(selectedKeyPointIds[node.id] || []).length}/{node.keyPoints.length})
                    </span>
                    <X className="w-3 h-3 text-gray-500 hover:text-white" />
                  </span>
                ))}
            </div>

            <button 
              onClick={clearReferences}
              className="text-[10px] text-gray-500 hover:text-white font-mono font-bold hover:underline cursor-pointer transition-all uppercase shrink-0"
            >
              Clear All
            </button>
          </div>
        )}

        {/* Action Button Bar above Input Box */}
        <div className="flex items-center gap-2 mb-2.5">
          <button
            type="button"
            onClick={() => setShowPlanetSelector(!showPlanetSelector)}
            className={`px-3 py-1.5 rounded-lg transition-all flex items-center gap-1.5 text-xs font-mono font-medium cursor-pointer border ${
              showPlanetSelector 
                ? "bg-[#FF8205] border-[#FF8205] text-black font-semibold" 
                : "bg-[#161616] border-[#262626] text-gray-400 hover:text-white hover:border-gray-700"
            }`}
            title="Inject memory coordinates to active context"
          >
            <Layers className="w-3.5 h-3.5" />
            <span>Reference Memory Planet</span>
          </button>
        </div>

        <form onSubmit={handleSendMessage} className="relative flex items-center">
          <input
            type="text"
            value={inputText}
            onChange={(e) => setInputText(e.target.value)}
            placeholder={
              selectedNodeIds.length > 0 
                ? "Ask me anything about these referenced memory planets..." 
                : "Ask Mistral Vibe anything, or reference a Memory Planet..."
            }
            disabled={isSending}
            className="w-full bg-[#111111] border border-[#262626] focus:border-[#FF8205] focus:ring-1 focus:ring-[#FF8205] transition-all rounded-xl pl-4 pr-12 py-3.5 text-sm text-white placeholder-gray-500 focus:outline-none"
          />

          <button
            type="submit"
            disabled={!inputText.trim() || isSending}
            className="absolute right-3 p-2 bg-[#FF8205] text-black hover:bg-[#ff8c38] rounded-lg cursor-pointer disabled:opacity-40 disabled:hover:bg-[#FF8205] transition-all flex items-center justify-center font-bold"
          >
            <Send className="w-3.5 h-3.5" />
          </button>
        </form>
      </div>

      {/* Floating Reference Drawer/Selector Panel (Overlaid elegantly above chat) */}
      {showPlanetSelector && (
        <div className="absolute bottom-20 left-6 z-30 w-96 max-h-80 bg-[#0d0d0d] border border-[#262626] rounded-2xl shadow-[0_10px_40px_rgba(0,0,0,0.85)] flex flex-col overflow-hidden animate-in fade-in slide-in-from-bottom-4 duration-200">
          
          {activeNodeDetailId ? (() => {
            const activeNode = nodes.find(n => n.id === activeNodeDetailId);
            return (
              <>
                {/* Detail Header */}
                <div className="px-4 py-3 border-b border-[#262626] flex items-center justify-between bg-[#111111]">
                  <button 
                    onClick={() => setActiveNodeDetailId(null)}
                    className="text-xs text-gray-400 hover:text-white flex items-center gap-1 font-mono hover:underline bg-transparent border-0 cursor-pointer"
                  >
                    <ArrowLeft className="w-4 h-4" />
                    <span>Back</span>
                  </button>
                  <div className="flex-1 truncate mx-2 text-right">
                    <span className="text-xs font-bold text-white truncate inline-block max-w-[150px]">{activeNode?.title}</span>
                  </div>
                </div>

                {/* Summary Subtitle */}
                <div className="px-4 py-2 border-b border-[#1a1a1a] bg-[#080808] text-[10.5px] text-gray-400 italic leading-relaxed line-clamp-2 select-text">
                  {activeNode?.summary}
                </div>

                {/* Key takeaways list */}
                <div className="flex-1 overflow-y-auto p-3 space-y-2 bg-[#0a0a0a]">
                  {activeNode?.keyPoints.map((kp) => {
                    const isKpSelected = (selectedKeyPointIds[activeNode.id] || []).includes(kp.id);
                    return (
                      <div
                        key={kp.id}
                        onClick={() => toggleKeyPointSelection(activeNode.id, kp.id)}
                        className={`flex items-start gap-3 p-2.5 rounded-xl border text-left cursor-pointer transition-all ${
                          isKpSelected 
                            ? "bg-[#1e110a] border-[#FF8205]/40 text-white shadow-sm" 
                            : "bg-[#111111] border-[#262626] hover:bg-[#1a1a1a] hover:border-gray-700 text-gray-300"
                        }`}
                      >
                        <div className="flex-1 min-w-0 select-text">
                          <p className="text-xs font-mono leading-relaxed">{kp.text}</p>
                        </div>
                        <div className={`w-4 h-4 rounded border shrink-0 flex items-center justify-center transition-colors ${
                          isKpSelected 
                            ? "bg-[#FF8205] border-[#FF8205] text-black" 
                            : "border-[#333]"
                        }`}>
                          {isKpSelected && <Check className="w-3 h-3 stroke-[3]" />}
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Detail Footer */}
                <div className="px-4 py-2.5 bg-[#111111] border-t border-[#262626] flex items-center justify-between text-[10px] font-mono text-gray-500">
                  <button
                    onClick={() => {
                      if (!activeNode) return;
                      const currentSelected = selectedKeyPointIds[activeNode.id] || [];
                      const allIds = activeNode.keyPoints.map(kp => kp.id);
                      if (currentSelected.length === allIds.length) {
                        setSelectedKeyPointIds(prev => {
                          const updated = { ...prev };
                          delete updated[activeNode.id];
                          return updated;
                        });
                        setSelectedNodeIds(prev => prev.filter(id => id !== activeNode.id));
                      } else {
                        setSelectedKeyPointIds(prev => ({
                          ...prev,
                          [activeNode.id]: allIds
                        }));
                        setSelectedNodeIds(prev => prev.includes(activeNode.id) ? prev : [...prev, activeNode.id]);
                      }
                    }}
                    className="hover:text-white transition-colors hover:underline font-bold bg-transparent border-0 cursor-pointer"
                  >
                    {(selectedKeyPointIds[activeNode?.id || ""] || []).length === (activeNode?.keyPoints.length || 0) ? "Select None" : "Select All"}
                  </button>
                  <button
                    onClick={() => setActiveNodeDetailId(null)}
                    className="text-[#FF8205] hover:underline font-bold uppercase tracking-wider bg-transparent border-0 cursor-pointer"
                  >
                    Confirm
                  </button>
                </div>
              </>
            );
          })() : (
            <>
              {/* Selector Header */}
              <div className="px-4 py-3 border-b border-[#262626] flex items-center justify-between bg-[#111111]">
                <div className="flex items-center gap-2">
                  <Brain className="w-4 h-4 text-[#FF8205]" />
                  <span className="text-xs font-bold tracking-wide uppercase text-white font-mono">Reference Memory Planets</span>
                </div>
                <button 
                  onClick={() => setShowPlanetSelector(false)}
                  className="text-gray-500 hover:text-white transition-colors bg-transparent border-0 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Selector Search */}
              <div className="px-3.5 py-2 border-b border-[#1a1a1a] flex items-center gap-2">
                <Search className="w-3.5 h-3.5 text-gray-500" />
                <input
                  type="text"
                  value={selectorSearch}
                  onChange={(e) => setSelectorSearch(e.target.value)}
                  placeholder="Search planet node coordinates..."
                  className="w-full bg-transparent text-xs text-white placeholder-gray-600 focus:outline-none font-mono"
                />
              </div>

              {/* Planet Nodes List scrollable area */}
              <div className="flex-1 overflow-y-auto p-2 space-y-1.5 bg-[#0a0a0a]">
                {filteredNodes.length === 0 ? (
                  <div className="py-8 text-center text-xs text-gray-600 font-mono">
                    No matching coordinates found.
                  </div>
                ) : (
                  filteredNodes.map((node) => {
                    const isSelected = selectedNodeIds.includes(node.id);
                    return (
                      <div
                        key={node.id}
                        className={`flex items-center justify-between gap-3 p-2.5 rounded-xl border transition-all cursor-pointer group ${
                          isSelected 
                            ? "bg-[#1e110a] border-[#FF8205]/40 text-white shadow-md" 
                            : "bg-[#111111] border-[#262626] hover:bg-[#1a1a1a] hover:border-gray-700 text-gray-300"
                        }`}
                      >
                        {/* Interactive Details Area */}
                        <div 
                          onClick={() => setActiveNodeDetailId(node.id)}
                          className="flex-1 min-w-0 pr-1 py-0.5"
                          title="Click to view detailed takeaways and check specific items"
                        >
                          <div className="flex items-center gap-1.5 mb-1">
                            <span className="w-2 h-2 rounded-full shrink-0 animate-pulse" style={{ backgroundColor: node.color }} />
                            <h4 className="text-xs font-bold text-white truncate group-hover:text-[#FF8205] transition-colors flex items-center gap-1">
                              {node.title}
                              <span className="text-[9px] text-gray-500 font-mono font-normal bg-white/5 px-1.5 rounded ml-1">
                                ({(selectedKeyPointIds[node.id] || []).length}/{node.keyPoints.length})
                              </span>
                            </h4>
                          </div>
                          <p className="text-[10.5px] text-gray-400 line-clamp-1 font-mono leading-relaxed">
                            {node.summary}
                          </p>
                        </div>

                        {/* Quick Checkbox */}
                        <div 
                          onClick={(e) => {
                            e.stopPropagation();
                            toggleNodeSelection(node.id);
                          }}
                          className={`w-5 h-5 rounded border shrink-0 flex items-center justify-center transition-all ${
                            isSelected 
                              ? "bg-[#FF8205] border-[#FF8205] text-black scale-105" 
                              : "border-[#333] hover:border-gray-500 hover:bg-white/5"
                          }`}
                          title="Toggle referencing all items of this planet"
                        >
                          {isSelected && <Check className="w-3.5 h-3.5 stroke-[3]" />}
                        </div>
                      </div>
                    );
                  })
                )}
              </div>

              {/* Selector Footer */}
              <div className="px-4 py-2.5 bg-[#111111] border-t border-[#262626] flex items-center justify-between text-[10px] font-mono text-gray-500">
                <span>{selectedNodeIds.length} planets selected as active orbit</span>
                <button
                  onClick={() => setShowPlanetSelector(false)}
                  className="text-[#FF8205] hover:underline font-bold bg-transparent border-0 cursor-pointer"
                >
                  Done
                </button>
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
}
