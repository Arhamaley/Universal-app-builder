"use client";

import { useEffect, useRef, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import {
  Bot,
  Loader2,
  MessageSquare,
  RotateCcw,
  Send,
  Sparkles,
  X,
} from "lucide-react";
import type { ChatProjectContext } from "@/lib/ai/chatbot";
import { cn } from "@/lib/utils";

interface UiChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  suggestedPrompt?: string;
}

let msgSeq = 1;
function createMsgId(prefix: string): string {
  msgSeq += 1;
  return `${prefix}-${msgSeq}`;
}

const STARTER_PROMPTS = [
  "How do I clone a website from a URL?",
  "Write a prompt for a restaurant site with booking",
  "How can I make my menu & buttons interactive?",
];

const INITIAL_MESSAGE: UiChatMessage = {
  id: "welcome",
  role: "assistant",
  content:
    "Hi! I'm your AI Assistant. Ask me how to clone a website or app, write a stronger prompt, or improve your live project.",
};

export function AiChatbot() {
  const pathname = usePathname();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState<UiChatMessage[]>([INITIAL_MESSAGE]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [applyingId, setApplyingId] = useState<string | null>(null);
  const [modelBadge, setModelBadge] = useState<string>("AI Ready");
  const [projectCtx, setProjectCtx] = useState<ChatProjectContext | undefined>(undefined);
  const scrollRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    function handleProjectContext(e: Event) {
      const custom = e as CustomEvent<ChatProjectContext | undefined>;
      setProjectCtx(custom.detail);
    }
    window.addEventListener("uab:project-context", handleProjectContext);
    return () => window.removeEventListener("uab:project-context", handleProjectContext);
  }, []);

  useEffect(() => {
    if (open && scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages, open, busy]);

  if (pathname?.startsWith("/p/")) {
    return null;
  }

  async function sendMessage(rawText: string) {
    const text = rawText.trim();
    if (!text || busy) return;

    const userMsg: UiChatMessage = {
      id: createMsgId("u"),
      role: "user",
      content: text,
    };
    const nextHistory = [...messages, userMsg];
    setMessages(nextHistory);
    setInput("");
    setBusy(true);

    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          messages: nextHistory
            .filter((m) => m.id !== "welcome")
            .map((m) => ({ role: m.role, content: m.content })),
          projectContext: {
            ...(pathname?.startsWith("/studio") ? projectCtx : undefined),
            currentPage: pathname || "/",
          },
        }),
      });
      const data = (await res.json()) as {
        reply?: string;
        suggestedPrompt?: string;
        modelName?: string;
        error?: string;
      };
      if (res.status === 401) {
        setMessages((prev) => [
          ...prev,
          {
            id: createMsgId("e"),
            role: "assistant",
            content: "Please sign in first (click Sign In at the top right) to chat with the AI Assistant.",
          },
        ]);
        return;
      }
      if (!res.ok || !data.reply) {
        setMessages((prev) => [
          ...prev,
          {
            id: createMsgId("e"),
            role: "assistant",
            content: data.error ?? "Sorry, I could not reply right now.",
          },
        ]);
        return;
      }

      if (data.modelName) setModelBadge(data.modelName);
      setMessages((prev) => [
        ...prev,
        {
          id: createMsgId("a"),
          role: "assistant",
          content: data.reply!,
          suggestedPrompt: data.suggestedPrompt,
        },
      ]);
    } catch {
      setMessages((prev) => [
        ...prev,
        {
          id: createMsgId("e"),
          role: "assistant",
          content: "Network error reaching the AI assistant.",
        },
      ]);
    } finally {
      setBusy(false);
    }
  }

  async function handleApplyPrompt(msgId: string, promptText: string) {
    if (pathname?.startsWith("/studio")) {
      window.dispatchEvent(
        new CustomEvent("uab:apply-prompt", { detail: { prompt: promptText } }),
      );
      return;
    }

    setApplyingId(msgId);
    try {
      const res = await fetch("/api/projects", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name:
            promptText
              .replace(/^(build|create|make|design|update)\s+(a|an|the)?\s*/i, "")
              .split(/\s+/)
              .slice(0, 4)
              .join(" ")
              .slice(0, 48) || "AI Project",
          framework: "static_html",
        }),
      });
      const data = (await res.json()) as { project?: { id: string } };
      if (res.ok && data.project?.id) {
        setOpen(false);
        router.push(
          `/studio?project=${data.project.id}&autoprompt=${encodeURIComponent(promptText)}`,
        );
      } else {
        router.push("/login");
      }
    } finally {
      setApplyingId(null);
    }
  }

  return (
    <div className="fixed bottom-4 right-4 z-50 flex flex-col items-end gap-2.5">
      {open && (
        <section
          aria-label="AI Chatbot"
          className="w-[360px] max-w-[calc(100vw-2rem)] h-[490px] max-h-[calc(100vh-5.5rem)] rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 shadow-xl flex flex-col overflow-hidden"
        >
          <div className="px-4 py-3 border-b border-slate-200 dark:border-zinc-800 bg-slate-50 dark:bg-zinc-900 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <div className="w-7 h-7 rounded-lg bg-slate-900 dark:bg-zinc-100 flex items-center justify-center shrink-0">
                <Bot className="w-4 h-4 text-white dark:text-zinc-950" />
              </div>
              <div className="min-w-0">
                <div className="text-xs font-semibold text-slate-900 dark:text-zinc-100 truncate">
                  AI Assistant
                </div>
                <div className="text-[10px] text-slate-500 dark:text-zinc-400 truncate">
                  {modelBadge}
                </div>
              </div>
            </div>

            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => setMessages([INITIAL_MESSAGE])}
                title="Reset conversation"
                className="p-1.5 rounded-md text-slate-500 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-zinc-100 hover:bg-slate-200 dark:hover:bg-zinc-800 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setOpen(false)}
                title="Close chat"
                className="p-1.5 rounded-md text-slate-500 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-zinc-100 hover:bg-slate-200 dark:hover:bg-zinc-800 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          <div ref={scrollRef} className="flex-1 overflow-y-auto p-3.5 space-y-3 bg-white dark:bg-zinc-950">
            {messages.map((msg) => (
              <div
                key={msg.id}
                className={cn(
                  "flex flex-col gap-1.5 max-w-[90%]",
                  msg.role === "user" ? "ml-auto items-end" : "mr-auto items-start",
                )}
              >
                <div
                  className={cn(
                    "rounded-2xl px-3.5 py-2 text-xs leading-relaxed whitespace-pre-wrap",
                    msg.role === "user"
                      ? "bg-slate-900 dark:bg-zinc-100 text-white dark:text-zinc-950 rounded-br-sm"
                      : "bg-slate-100 dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 text-slate-800 dark:text-zinc-200 rounded-bl-sm",
                  )}
                >
                  {msg.content}
                </div>

                {msg.suggestedPrompt && (
                  <div className="w-full rounded-xl border border-blue-200 dark:border-blue-800/70 bg-blue-50/70 dark:bg-blue-950/30 p-2.5 space-y-2">
                    <div className="text-[11px] font-mono text-slate-700 dark:text-zinc-200 leading-relaxed select-all">
                      {msg.suggestedPrompt}
                    </div>
                    <button
                      type="button"
                      disabled={applyingId === msg.id}
                      onClick={() => handleApplyPrompt(msg.id, msg.suggestedPrompt!)}
                      className="inline-flex items-center gap-1.5 text-[11px] font-semibold px-2.5 py-1 rounded-lg bg-blue-600 hover:bg-blue-700 text-white cursor-pointer transition"
                    >
                      <Sparkles className="w-3 h-3" />
                      {applyingId === msg.id
                        ? "Opening Studio..."
                        : pathname?.startsWith("/studio")
                          ? "Apply in Studio"
                          : "Build This in Studio"}
                    </button>
                  </div>
                )}
              </div>
            ))}

            {messages.length === 1 && (
              <div className="space-y-1.5 pt-1">
                <div className="text-[10px] uppercase tracking-wider text-slate-400 dark:text-zinc-500 font-semibold">
                  Quick Questions
                </div>
                {STARTER_PROMPTS.map((q) => (
                  <button
                    key={q}
                    type="button"
                    onClick={() => sendMessage(q)}
                    className="w-full text-left text-[11px] px-2.5 py-1.5 rounded-lg bg-slate-50 dark:bg-zinc-900 hover:bg-slate-100 dark:hover:bg-zinc-800 border border-slate-200 dark:border-zinc-800 text-slate-700 dark:text-zinc-300 cursor-pointer transition"
                  >
                    {q}
                  </button>
                ))}
              </div>
            )}

            {busy && (
              <div className="inline-flex items-center gap-2 text-xs text-slate-600 dark:text-zinc-300 bg-slate-100 dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 rounded-2xl px-3 py-2">
                <Loader2 className="w-3.5 h-3.5 animate-spin text-blue-600" />
                Thinking...
              </div>
            )}
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              sendMessage(input);
            }}
            className="p-2.5 border-t border-slate-200 dark:border-zinc-800 bg-slate-50 dark:bg-zinc-900 flex items-center gap-2"
          >
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Ask anything or describe a change..."
              className="flex-1 rounded-xl bg-white dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800 px-3 py-2 text-xs text-slate-900 dark:text-zinc-100 placeholder:text-slate-400 dark:placeholder:text-zinc-500 focus:outline-none focus:border-blue-600"
            />
            <button
              type="submit"
              disabled={!input.trim() || busy}
              aria-label="Send message"
              className="p-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white disabled:opacity-50 cursor-pointer shrink-0"
            >
              <Send className="w-3.5 h-3.5" />
            </button>
          </form>
        </section>
      )}

      <button
        type="button"
        onClick={() => setOpen((s) => !s)}
        aria-label={open ? "Minimize AI Chatbot" : "Open AI Chatbot"}
        className="inline-flex items-center gap-2 rounded-2xl bg-slate-900/95 dark:bg-zinc-100/95 backdrop-blur-md hover:bg-slate-800 dark:hover:bg-white text-white dark:text-zinc-950 text-xs font-semibold px-4 py-2.5 shadow-xl ring-1 ring-black/10 dark:ring-white/15 cursor-pointer transition-all duration-200 hover:-translate-y-0.5 active:scale-[0.98]"
      >
        <MessageSquare className="w-4 h-4" />
        {open ? "Close AI Chat" : "AI Chatbot"}
      </button>
    </div>
  );
}
