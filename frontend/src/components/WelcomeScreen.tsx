import React from "react";
import { ConversationNode, ChatMessage } from "../types";
import InteractiveChat from "./InteractiveChat";

interface WelcomeScreenProps {
  nodes: ConversationNode[];
  messages: ChatMessage[];
  setMessages: React.Dispatch<React.SetStateAction<ChatMessage[]>>;
  onGoToMemory: () => void;
  onPlantNewNode: (title: string, text: string) => void;
  isGeneratingNode: boolean;
}

export default function WelcomeScreen({
  nodes,
  messages,
  setMessages,
  onGoToMemory,
  onPlantNewNode,
  isGeneratingNode
}: WelcomeScreenProps) {
  return (
    <div className="flex-1 flex flex-col h-full relative">
      {/* Real Interactive Chat core component directly loaded, no work modes distinction */}
      <InteractiveChat 
        nodes={nodes} 
        messages={messages}
        setMessages={setMessages}
        onGoToMemory={onGoToMemory} 
      />
    </div>
  );
}
