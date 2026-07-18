import {
  Search,
  PanelLeft,
  Plus,
  LayoutGrid,
  Clock,
  FolderPlus,
  ChevronDown,
  ChevronsUpDown,
  MessageSquare,
} from "lucide-react";
import MistralMark from "./MistralMark";

export type View = "welcome" | "chat" | "contexte";

interface SidebarProps {
  view: View;
  onSelectView: (view: View) => void;
  onNewChat: () => void;
  chats: string[];
}

const TABS = ["Chat", "Work", "Code"] as const;

export default function Sidebar({ view, onSelectView, onNewChat, chats }: SidebarProps) {
  return (
    <aside className="w-64 h-full bg-sidebar border-r border-line flex flex-col shrink-0 select-none">
      <div className="px-3 py-3 flex items-center justify-between">
        <div className="flex items-center gap-2 cursor-pointer">
          <MistralMark size={22} />
          <span className="font-semibold text-[15px]">Vibe</span>
          <ChevronDown className="w-3.5 h-3.5 text-muted" />
        </div>
        <div className="flex items-center gap-1 text-muted">
          <button className="p-1.5 hover:bg-hover rounded-md transition-colors">
            <Search className="w-4 h-4" />
          </button>
          <button className="p-1.5 hover:bg-hover rounded-md transition-colors">
            <PanelLeft className="w-4 h-4" />
          </button>
        </div>
      </div>

      <div className="px-3 pb-2">
        <div className="flex bg-[#e9e6df] rounded-lg p-0.5">
          {TABS.map((tab) => (
            <button
              key={tab}
              className={`flex-1 text-[13px] font-medium py-1.5 rounded-md transition-all ${
                tab === "Work"
                  ? "bg-paper shadow-sm text-ink"
                  : "text-muted hover:text-ink"
              }`}
            >
              {tab}
            </button>
          ))}
        </div>
      </div>

      <nav className="px-2 flex flex-col gap-0.5">
        <button
          onClick={onNewChat}
          className="w-full flex items-center gap-2.5 px-2.5 py-2 text-[13.5px] font-semibold rounded-lg hover:bg-hover transition-colors text-left"
        >
          <Plus className="w-4 h-4" />
          New chat
        </button>
        <button
          onClick={() => onSelectView("contexte")}
          className={`w-full flex items-center gap-2.5 px-2.5 py-2 text-[13.5px] rounded-lg transition-colors text-left ${
            view === "contexte"
              ? "bg-hover text-ink font-medium"
              : "hover:bg-hover text-ink"
          }`}
        >
          <LayoutGrid className="w-4 h-4" />
          Context
        </button>
        <button className="w-full flex items-center justify-between px-2.5 py-2 text-[13.5px] rounded-lg hover:bg-hover transition-colors text-left">
          <span className="flex items-center gap-2.5">
            <Clock className="w-4 h-4" />
            Scheduled
          </span>
          <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-[#e3e7fb] text-[#4f5bd5]">
            Preview
          </span>
        </button>
      </nav>

      <div className="px-4 mt-4 mb-1 flex items-center justify-between">
        <span className="text-[11px] font-semibold uppercase tracking-wide text-muted">
          Projects
        </span>
        <button className="text-muted hover:text-ink transition-colors">
          <FolderPlus className="w-3.5 h-3.5" />
        </button>
      </div>

      <div className="px-4 mt-3 mb-1">
        <span className="text-[11px] font-semibold uppercase tracking-wide text-muted">
          Chats
        </span>
      </div>
      <div className="px-2 flex-1 overflow-y-auto flex flex-col gap-0.5">
        {chats.map((chat) => (
          <button
            key={chat}
            onClick={() => onSelectView("welcome")}
            className="w-full flex items-center gap-2.5 px-2.5 py-1.5 text-[13px] rounded-lg hover:bg-hover transition-colors text-left text-ink/90"
          >
            <MessageSquare className="w-3.5 h-3.5 text-muted shrink-0" />
            <span className="truncate">{chat}</span>
          </button>
        ))}
      </div>

      <div className="p-2 border-t border-line">
        <button className="w-full flex items-center gap-2.5 px-2 py-2 rounded-lg hover:bg-hover transition-colors">
          <span className="w-7 h-7 rounded-full bg-[#3b3a37] text-white text-[11px] font-semibold flex items-center justify-center">
            WB
          </span>
          <span className="flex flex-col items-start leading-tight">
            <span className="text-[13px] font-medium">Personal</span>
            <span className="text-[11px] text-muted">Free</span>
          </span>
          <ChevronsUpDown className="w-3.5 h-3.5 text-muted ml-auto" />
        </button>
        <button className="w-full mt-1.5 flex items-center gap-2 px-3 py-2 rounded-lg text-[13px] font-medium text-white bg-gradient-to-r from-mistral-amber to-mistral-orange hover:opacity-95 transition-opacity">
          <span className="text-base leading-none">↑</span>
          Upgrade to Pro
        </button>
      </div>
    </aside>
  );
}
