import { useEffect, useState } from "react";
import Sidebar, { View } from "./components/Sidebar";
import WelcomeScreen from "./components/WelcomeScreen";
import ContexteGraph from "./components/ContexteGraph";
import ChatView, { ChatMessage } from "./components/ChatView";
import { GraphData } from "./types";

export default function App() {
  const [view, setView] = useState<View>("welcome");
  const [graph, setGraph] = useState<GraphData>({ clusters: [], links: [] });
  const [tokensSaved, setTokensSaved] = useState(0);
  const [pulsedNodeIds, setPulsedNodeIds] = useState<string[]>([]);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [highlight, setHighlight] = useState<string | null>(null);

  const openContexte = (label?: string) => {
    setHighlight(label ?? null);
    setView("contexte");
  };

  // The CLI writes into the same transcript: show its turns here too.
  const loadConversation = async () => {
    try {
      const res = await fetch("/api/conversation");
      const data = await res.json();
      const turns = (data.turns || []) as {
        role: string;
        content: string;
        memories?: string[];
      }[];
      if (turns.length === 0) return;
      setMessages(
        turns.map((t) => ({
          role: t.role === "assistant" ? "assistant" : "user",
          content: t.content,
          memories: t.memories,
        }))
      );
      setView((v) => (v === "welcome" ? "chat" : v));
    } catch {
      /* keep the local conversation */
    }
  };

  const fetchGraph = async () => {
    try {
      const res = await fetch("/api/graph");
      const data = await res.json();
      setGraph({ clusters: data.clusters || [], links: data.links || [] });
    } catch {
      setGraph({ clusters: [], links: [] });
    }
  };

  useEffect(() => {
    fetchGraph();
    loadConversation();
  }, []);

  // Live updates from the MNEME server: graph changes + retrieval pulses.
  useEffect(() => {
    let ws: WebSocket | null = null;
    let closed = false;
    const connect = () => {
      ws = new WebSocket(`ws://${window.location.host}/ws`);
      ws.onmessage = (event) => {
        let msg: { type?: string; tokens_saved_total?: number; node_ids?: string[] };
        try {
          msg = JSON.parse(event.data);
        } catch {
          return;
        }
        if (msg.type === "graph") fetchGraph();
        if (msg.type === "counter") setTokensSaved(msg.tokens_saved_total || 0);
        if (msg.type === "node_retrieved") {
          setTokensSaved(msg.tokens_saved_total || 0);
          setPulsedNodeIds(msg.node_ids || []);
          setView("contexte");
          setTimeout(() => setPulsedNodeIds([]), 3000);
        }
      };
      ws.onclose = () => {
        if (!closed) setTimeout(connect, 2000);
      };
    };
    connect();
    return () => {
      closed = true;
      ws?.close();
    };
  }, []);

  return (
    <div className="w-screen h-screen flex overflow-hidden bg-paper text-ink">
      <Sidebar
        view={view}
        onSelectView={setView}
        onNewChat={async () => {
          setMessages([]);
          setHighlight(null);
          setView("welcome");
          try {
            await fetch("/api/conversation/reset", { method: "POST" });
          } catch {
            /* local reset already happened */
          }
        }}
        chats={["Memory Graph Integration", "MNEME fusion", "Neo4j session memory"]}
      />
      <main className="flex-1 h-full flex flex-col min-w-0">
        {view === "welcome" ? (
          <WelcomeScreen
            onOpenContexte={() => openContexte()}
            onSend={(text) => {
              setMessages([{ role: "user", content: text }]);
              setView("chat");
            }}
          />
        ) : view === "chat" ? (
          <ChatView
            messages={messages}
            setMessages={setMessages}
            onOpenContexte={openContexte}
            onGraphChanged={fetchGraph}
          />
        ) : (
          <ContexteGraph
            graph={graph}
            pulsedNodeIds={pulsedNodeIds}
            tokensSaved={tokensSaved}
            highlight={highlight}
            onGraphChanged={fetchGraph}
          />
        )}
      </main>
    </div>
  );
}
