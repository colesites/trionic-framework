"use client";

import { useMemo, useState } from "react";

export interface AIChatMessage {
  role: "system" | "user" | "assistant";
  content: string;
}

export interface AIChatProps {
  endpoint?: string;
  placeholder?: string;
  className?: string;
  initialMessages?: AIChatMessage[];
}

export function AIChat(props: AIChatProps) {
  const {
    endpoint = "/api/ai/chat",
    placeholder = "Ask something...",
    className,
    initialMessages = [{ role: "assistant", content: "Hi, I am your Trionic AI assistant." }],
  } = props;

  const [messages, setMessages] = useState<AIChatMessage[]>(initialMessages);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);

  const history = useMemo(() => messages.filter((msg) => msg.role !== "system"), [messages]);

  return (
    <section className={className}>
      <div style={{ border: "1px solid #d0d5dd", borderRadius: 12, padding: "1rem", minHeight: 180 }}>
        {history.map((message, index) => (
          <p key={`${message.role}-${index}`} style={{ margin: "0 0 0.625rem", whiteSpace: "pre-wrap" }}>
            <strong>{message.role === "assistant" ? "AI" : "You"}:</strong> {message.content}
          </p>
        ))}
      </div>
      <form
        style={{ display: "flex", gap: "0.5rem", marginTop: "0.75rem" }}
        onSubmit={async (event) => {
          event.preventDefault();
          const value = input.trim();
          if (!value || loading) {
            return;
          }

          const nextMessages = [...messages, { role: "user", content: value } as AIChatMessage];
          setMessages(nextMessages);
          setInput("");
          setLoading(true);

          try {
            const response = await fetch(endpoint, {
              method: "POST",
              headers: {
                "content-type": "application/json",
              },
              body: JSON.stringify({ messages: nextMessages }),
            });

            const body = (await response.json()) as { text?: string; error?: string };
            const text = body.text ?? body.error ?? "No response";
            setMessages((current) => [...current, { role: "assistant", content: text }]);
          } catch (error) {
            setMessages((current) => [
              ...current,
              {
                role: "assistant",
                content: `Request failed: ${error instanceof Error ? error.message : String(error)}`,
              },
            ]);
          } finally {
            setLoading(false);
          }
        }}
      >
        <input
          value={input}
          onChange={(event) => setInput(event.currentTarget.value)}
          placeholder={placeholder}
          style={{ flex: 1, padding: "0.625rem", borderRadius: 8, border: "1px solid #d0d5dd" }}
        />
        <button
          type="submit"
          disabled={loading}
          style={{ padding: "0.625rem 1rem", borderRadius: 8, border: "none", background: "#2563eb", color: "white" }}
        >
          {loading ? "Sending..." : "Send"}
        </button>
      </form>
    </section>
  );
}
