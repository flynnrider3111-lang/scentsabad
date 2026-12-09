"use client";

import { useEffect, useRef, useState } from "react";
import { MessageCircle, Send, Sparkles, X } from "lucide-react";
import { useStore } from "@/components/StoreProvider";
import { secureFetch } from "@/lib/client-security";

interface ChatMessage {
  role: "user" | "assistant";
  text: string;
}

function renderWithLinks(text: string) {
  const parts = text.split(/(\/product\/[a-z0-9-]+)/gi);
  return parts.map((part, i) =>
    part.toLowerCase().startsWith("/product/") ? (
      <a
        key={i}
        href={part}
        className="font-medium underline underline-offset-2"
      >
        View product
      </a>
    ) : (
      <span key={i}>{part}</span>
    )
  );
}

export function AssistantChat() {
  const { t } = useStore();
  const [enabled, setEnabled] = useState<boolean | null>(null);
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const scrollRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    let cancelled = false;
    secureFetch("/api/assistant", { method: "GET" })
      .then(async (r) => {
        if (cancelled) return;
        if (!r.ok) {
          setEnabled(false);
          return;
        }
        const d = (await r.json()) as { enabled?: boolean };
        setEnabled(d.enabled === true);
      })
      .catch(() => {
        if (!cancelled) setEnabled(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    const el = scrollRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [messages, open, sending]);

  if (enabled !== true) return null;

  const shown: ChatMessage[] =
    messages.length > 0
      ? messages
      : [{ role: "assistant", text: t.assistant.greeting }];

  async function send(text: string) {
    const trimmed = text.trim();
    if (!trimmed || sending) return;
    const userMsg: ChatMessage = { role: "user", text: trimmed };
    const next = [...messages, userMsg].slice(-8);
    setMessages(next);
    setInput("");
    setSending(true);
    try {
      const res = await secureFetch("/api/assistant", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          message: trimmed,
          history: messages.slice(-6),
        }),
      });
      const data = (await res.json()) as { reply?: string; error?: string };
      if (!res.ok || !data.reply) {
        setMessages([
          ...next,
          { role: "assistant", text: data.error || t.assistant.error },
        ]);
      } else {
        setMessages([...next, { role: "assistant", text: data.reply }]);
      }
    } catch {
      setMessages([...next, { role: "assistant", text: t.assistant.error }]);
    } finally {
      setSending(false);
    }
  }

  return (
    <div className="fixed bottom-5 right-5 z-50 flex flex-col items-end gap-3">
      {open && (
        <div className="flex h-[min(70vh,540px)] w-[min(92vw,380px)] flex-col overflow-hidden rounded-2xl border border-[#e5e0d5] bg-[#FCFBF8] shadow-2xl">
          <div className="flex items-center justify-between bg-[#141413] px-4 py-3 text-white">
            <div className="flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-[#c9a86a]" />
              <span className="font-serif text-lg">{t.assistant.title}</span>
            </div>
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label={t.assistant.close}
              className="rounded-full p-1 hover:bg-white/10"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
          <div
            ref={scrollRef}
            className="flex-1 space-y-3 overflow-y-auto px-4 py-4"
          >
            {shown.map((m, i) => (
              <div
                key={i}
                className={`flex ${m.role === "user" ? "justify-end" : "justify-start"}`}
              >
                <div
                  className={`max-w-[85%] whitespace-pre-wrap rounded-2xl px-3.5 py-2.5 text-sm leading-relaxed ${
                    m.role === "user"
                      ? "bg-[#141413] text-white"
                      : "border border-[#e5e0d5] bg-white text-[#141413]"
                  }`}
                >
                  {m.role === "assistant" ? renderWithLinks(m.text) : m.text}
                </div>
              </div>
            ))}
            {sending && (
              <div className="flex justify-start">
                <div className="rounded-2xl border border-[#e5e0d5] bg-white px-3.5 py-2.5 text-sm text-[#6b675e]">
                  {t.assistant.thinking}
                </div>
              </div>
            )}
          </div>
          <div className="flex gap-2 overflow-x-auto px-4 pb-2">
            {[t.assistant.chip1, t.assistant.chip2, t.assistant.chip3].map(
              (chip) => (
                <button
                  key={chip}
                  type="button"
                  onClick={() => void send(chip)}
                  disabled={sending}
                  className="shrink-0 rounded-full border border-[#d8d2c4] bg-white px-3 py-1.5 text-xs text-[#141413] hover:border-[#8c7355] disabled:opacity-50"
                >
                  {chip}
                </button>
              )
            )}
          </div>
          <form
            className="flex gap-2 border-t border-[#e5e0d5] p-3"
            onSubmit={(e) => {
              e.preventDefault();
              void send(input);
            }}
          >
            <input
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder={t.assistant.placeholder}
              aria-label={t.assistant.placeholder}
              className="min-w-0 flex-1 rounded-full border border-[#d8d2c4] bg-white px-4 py-2 text-sm outline-none focus:border-[#8c7355]"
            />
            <button
              type="submit"
              disabled={sending || input.trim().length === 0}
              aria-label={t.assistant.send}
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#8c7355] text-white disabled:opacity-50"
            >
              <Send className="h-4 w-4" />
            </button>
          </form>
        </div>
      )}
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-label={open ? t.assistant.close : t.assistant.open}
        className="flex h-14 w-14 items-center justify-center rounded-full bg-[#141413] text-white shadow-xl hover:bg-[#2a2a28]"
      >
        {open ? <X className="h-6 w-6" /> : <MessageCircle className="h-6 w-6" />}
      </button>
    </div>
  );
}
