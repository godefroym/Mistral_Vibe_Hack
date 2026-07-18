import React from "react";
import { 
  MessageSquare, 
  Briefcase, 
  Code, 
  Plus, 
  Layers, 
  Calendar, 
  Globe, 
  Search, 
  ChevronDown, 
  ChevronsUpDown, 
  FolderPlus, 
  ChevronRight,
  Sparkles,
  Zap
} from "lucide-react";
import { ConversationNode } from "../types";

interface SidebarProps {
  activeTab: "chat" | "memory";
  setActiveTab: (tab: "chat" | "memory") => void;
  conversations: ConversationNode[];
  selectedNode: ConversationNode | null;
  onSelectNode: (node: ConversationNode) => void;
  onNewChat: () => void;
}

export default function Sidebar({
  activeTab,
  setActiveTab,
  conversations,
  selectedNode,
  onSelectNode,
  onNewChat
}: SidebarProps) {
  const [projectsExpanded, setProjectsExpanded] = React.useState(true);
  const [isContextExpanded, setIsContextExpanded] = React.useState(false);

  // Filter conversations for sidebar list based on search/category (or just show all)
  const sortedConversations = [...conversations].sort(
    (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
  );

  return (
    <aside 
      id="mistral-sidebar"
      className="w-64 h-full bg-[#111111] text-gray-300 flex flex-col border-r border-[#262626] select-none shrink-0 font-sans"
    >
      {/* 1. Header with Logo & Brand */}
      <div className="p-4 flex items-center justify-between border-b border-[#262626]">
        <div className="flex items-center gap-2">
          {/* Mistral-style custom orange M logo from design */}
          <div className="w-6 h-6 bg-[#FF8205] rounded-sm flex items-center justify-center font-bold text-black text-xs select-none">
            M
          </div>
          <div className="flex items-center gap-1 cursor-pointer hover:text-white transition-colors">
            <span className="font-display font-bold text-[15px] tracking-wide text-white">Mistral Memory</span>
            <ChevronDown className="w-3.5 h-3.5 text-gray-400 mt-0.5" />
          </div>
        </div>
        
        <div className="flex items-center gap-2 text-gray-400">
          <button className="p-1 hover:text-white hover:bg-[#1a1a1a] rounded transition-all cursor-pointer">
            <Search className="w-4 h-4" />
          </button>
          <button className="p-1 hover:text-white hover:bg-[#1a1a1a] rounded transition-all cursor-pointer">
            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 12h16M4 18h7" />
            </svg>
          </button>
        </div>
      </div>

      {/* 2. Action Buttons & Custom Sidebar Navigation */}
      <div className="px-3 pt-3 flex flex-col gap-1">
        <button 
          onClick={onNewChat}
          className="w-full flex items-center justify-between px-3 py-2 text-xs font-medium bg-[#1a1a1a] hover:bg-[#262626] text-white rounded-lg border border-[#262626] transition-all duration-150 cursor-pointer text-left"
        >
          <span className="flex items-center gap-2">
            <Plus className="w-3.5 h-3.5 text-[#FF8205]" />
            New Chat
          </span>
          <span className="text-[10px] text-gray-500 bg-[#0a0a0a] px-1.5 py-0.5 rounded border border-[#262626]">⌘K</span>
        </button>

        <div className="mt-2 flex flex-col gap-1 text-xs">
          {/* Context Option */}
          <button 
            onClick={() => setIsContextExpanded(!isContextExpanded)}
            className={`w-full flex items-center justify-between px-3 py-2 rounded-md transition-all cursor-pointer text-left ${
              isContextExpanded 
                ? "bg-[#1a1a1a] text-white border border-[#262626] font-medium" 
                : "text-gray-400 hover:text-gray-200 hover:bg-[#1a1a1a]"
            }`}
          >
            <span className="flex items-center gap-2.5">
              <Layers className="w-4 h-4 text-gray-400" />
              Context
            </span>
            <ChevronRight className={`w-3 h-3 text-gray-500 transition-transform duration-150 ${isContextExpanded ? "rotate-90 text-white" : ""}`} />
          </button>

          {isContextExpanded && (
            <div className="mx-2 p-3 bg-[#0d0d0d] border border-[#222] rounded-lg text-[11px] text-gray-500 font-mono space-y-1 animate-in fade-in slide-in-from-top-1">
              <div className="text-gray-400 font-bold uppercase tracking-wider text-[9px] mb-1.5 flex items-center gap-1.5">
                <Zap className="w-3 h-3 text-[#FF8205]" />
                Context Bar
              </div>
              <p className="text-gray-500 italic">No custom tool parameters active currently.</p>
            </div>
          )}

          {/* Scheduled Option */}
          <div className="w-full flex items-center justify-between px-3 py-2 rounded-md hover:bg-[#1a1a1a] text-gray-400 hover:text-gray-200 cursor-pointer transition-all">
            <span className="flex items-center gap-2.5">
              <Calendar className="w-4 h-4 text-gray-400" />
              Scheduled
            </span>
            <span className="text-[10px] bg-[#141F2D] text-[#3b9cff] px-1.5 py-0.5 rounded font-medium border border-[#1b3149]">Preview</span>
          </div>

          {/* Memory Option (ADD RIGHT BELOW SCHEDULED) */}
          <button 
            onClick={() => setActiveTab("memory")}
            className={`w-full flex items-center justify-between px-3 py-2 rounded-md transition-all cursor-pointer text-left ${
              activeTab === "memory" 
                ? "bg-[#FF8205]/10 text-[#FF8205] border border-[#FF8205]/30 font-medium" 
                : "text-gray-400 hover:text-gray-200 hover:bg-[#1a1a1a]"
            }`}
          >
            <span className="flex items-center gap-2.5">
              <Globe className={`w-4 h-4 ${activeTab === "memory" ? "text-[#FF8205] animate-pulse" : "text-gray-400"}`} />
              Memory Planet
            </span>
            <span className="text-[9px] text-gray-500 bg-[#1e110a] px-1 py-0.5 rounded border border-[#3a1e11] text-[#FF8205] font-mono font-bold uppercase tracking-wider">Obsidian</span>
          </button>
        </div>
      </div>

      {/* Divider */}
      <div className="mx-3 my-3 border-t border-[#262626]" />

      {/* 4. Projects Header */}
      <div className="px-3 flex items-center justify-between text-[11px] font-bold text-gray-500 uppercase tracking-wider">
        <button 
          onClick={() => setProjectsExpanded(!projectsExpanded)}
          className="flex items-center gap-1 hover:text-gray-300 cursor-pointer"
        >
          <ChevronRight className={`w-3 h-3 transition-transform ${projectsExpanded ? "rotate-90" : ""}`} />
          Projects
        </button>
        <FolderPlus className="w-3.5 h-3.5 text-gray-500 hover:text-gray-300 cursor-pointer" />
      </div>

      {projectsExpanded && (
        <div className="px-5 pt-1.5 pb-2 text-xs text-gray-500 flex flex-col gap-1">
          <div className="py-1 px-2 rounded hover:bg-[#1a1a1a] hover:text-gray-300 cursor-pointer flex items-center justify-between">
            <span>🪐 Personal memory index</span>
            <span className="text-[9px] bg-[#19141e] text-[#b388ff] px-1 py-0.2 rounded">Core</span>
          </div>
          <div className="py-1 px-2 rounded hover:bg-[#1a1a1a] hover:text-gray-300 cursor-pointer flex items-center justify-between">
            <span>🛸 Mistral Vibe drafts</span>
            <span className="text-[9px] bg-[#141e17] text-[#81c784] px-1 py-0.2 rounded">Auto</span>
          </div>
        </div>
      )}

      {/* Divider */}
      <div className="mx-3 my-1 border-t border-[#262626]" />

      {/* 5. Chats / Past planet conversations */}
      <div className="flex-1 flex flex-col min-h-0 pt-2">
        <div className="px-3 mb-1 text-[11px] font-bold text-gray-500 uppercase tracking-wider">
          Recent Memories
        </div>
        <div className="flex-1 overflow-y-auto px-2 flex flex-col gap-0.5 pb-4">
          {sortedConversations.map((c) => {
            const isSelected = selectedNode?.id === c.id;
            return (
              <button
                key={c.id}
                onClick={() => {
                  onSelectNode(c);
                  setActiveTab("memory"); // Reveal memory network when clicked
                }}
                className={`w-full text-left px-3 py-2 rounded-md text-xs transition-all duration-150 cursor-pointer flex items-center gap-2 group ${
                  isSelected 
                    ? "bg-[#1a1a1a] text-white font-medium border-l-2 border-[#FF8205]" 
                    : "text-gray-400 hover:text-white hover:bg-[#1a1a1a]"
                }`}
              >
                <span 
                  className="w-2 h-2 rounded-full shrink-0 group-hover:scale-125 transition-transform" 
                  style={{ backgroundColor: isSelected ? "#FF8205" : c.color }}
                />
                <span className="truncate flex-1">{c.title}</span>
                {c.category === "stitched" && (
                  <Sparkles className="w-3 h-3 text-[#FF1493] shrink-0" />
                )}
              </button>
            );
          })}
          {conversations.length === 0 && (
            <div className="text-[11px] text-gray-600 px-3 py-4 text-center">
              No dialog memory logged yet. Create a new memory or paste dialogue to begin.
            </div>
          )}
        </div>
      </div>

      {/* 6. Footer System Stats & User Profile Panel */}
      <div className="mt-auto border-t border-[#262626] bg-[#0d0d0d]">
        {/* System Stats from Design HTML */}
        <div className="p-3.5 border-b border-[#262626] text-[10px] text-gray-500 font-mono leading-relaxed">
          SYSTEM: <span className="text-[#FF8205] font-semibold">STABLE</span>
          <br/>
          MEM: <span className="text-gray-300">4.2GB</span> / 12GB
        </div>

        {/* User Card */}
        <div className="p-3 flex items-center justify-between text-xs hover:bg-[#1a1a1a] cursor-pointer transition-colors">
          <div className="flex items-center gap-2">
            <div className="w-6.5 h-6.5 rounded bg-gray-700 flex items-center justify-center text-white font-bold text-[10px]">
              DW
            </div>
            <div className="flex flex-col">
              <span className="font-semibold text-white text-[11.5px]">cc</span>
              <span className="text-[10px] text-gray-500">Free Account</span>
            </div>
          </div>
          <ChevronsUpDown className="w-3.5 h-3.5 text-gray-500" />
        </div>

        {/* Upgrade Card at Bottom */}
        <div className="p-2 border-t border-[#262626]">
          <div className="bg-[#1e110a] rounded-lg border border-[#3a1e11] p-2.5 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <div className="bg-[#FF8205] p-1.5 rounded text-black shrink-0">
                <Zap className="w-3.5 h-3.5" />
              </div>
              <div className="flex flex-col">
                <span className="text-white text-[11px] font-bold">Upgrade to Pro</span>
                <span className="text-[9.5px] text-[#A78BFA]">Infinite Memory Nodes</span>
              </div>
            </div>
            <span className="w-6.5 h-4.5 bg-gradient-to-r from-orange-500 to-red-500 rounded text-[8px] font-bold text-white flex items-center justify-center tracking-wider">PRO</span>
          </div>
        </div>
      </div>
    </aside>
  );
}
