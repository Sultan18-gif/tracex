import { useEffect, useRef, useState } from "react";
import "./VeyraAssistant.css";
import { authenticatedFetch } from "../api";

const starterPrompts = [
  { label: "Summarize a wallet investigation", message: "How should I summarize a wallet investigation?" },
  { label: "Explain this transaction risk", message: "How do I explain transaction risk in an investigation report?" },
  { label: "Search current crypto fraud news", message: "Search current crypto fraud news.", search: true },
];

const makeId = () => `${Date.now()}-${Math.random().toString(16).slice(2)}`;

function VeyraAssistant() {
  const [isOpen, setIsOpen] = useState(false);
  const [draft, setDraft] = useState("");
  const [messages, setMessages] = useState([]);
  const [searchWeb, setSearchWeb] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const messagesEndRef = useRef(null);
  const inputRef = useRef(null);

  useEffect(() => {
    if (isOpen) {
      window.setTimeout(() => inputRef.current?.focus(), 80);
    }
  }, [isOpen]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [messages, isLoading]);

  useEffect(() => {
    const onKeyDown = (event) => {
      if (event.key === "Escape") setIsOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const sendMessage = async (suggestedMessage, requestedSearch = searchWeb) => {
    const text = String(suggestedMessage ?? draft).trim();
    if (!text || isLoading) return;

    const userMessage = { id: makeId(), role: "user", text };
    const history = messages
      .filter((message) => message.role === "user" || message.role === "assistant")
      .slice(-10)
      .map(({ role, text: messageText }) => ({ role, text: messageText }));

    setMessages((current) => [...current, userMessage]);
    setDraft("");
    setIsLoading(true);

    try {
      const response = await authenticatedFetch("/api/veyra/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          message: text,
          history,
          search: requestedSearch,
        }),
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(payload.message || `VEYRA request failed (${response.status}).`);
      }

      setMessages((current) => [
        ...current,
        {
          id: makeId(),
          role: "assistant",
          text: payload.reply || "VEYRA did not return a response.",
          sources: Array.isArray(payload.sources) ? payload.sources : [],
        },
      ]);
    } catch (error) {
      const message = error instanceof Error ? error.message : "An unknown connection error occurred.";
      setMessages((current) => [
        ...current,
        {
          id: makeId(),
          role: "assistant",
          isError: true,
          text: `I could not complete that request. ${message}`,
        },
      ]);
    } finally {
      setIsLoading(false);
    }
  };

  const handleSubmit = (event) => {
    event.preventDefault();
    sendMessage();
  };

  return (
    <section className="veyra-assistant" aria-label="VEYRA AI assistant">
      {isOpen && (
        <aside className="veyra-panel" role="dialog" aria-modal="false" aria-labelledby="veyra-title">
          <header className="veyra-panel-header">
            <div className="veyra-title-group">
              <img src="/veyra-symbol-white.png" alt="" className="veyra-header-logo" />
              <div>
                <p className="veyra-kicker">INVESTIGATION COPILOT</p>
                <h2 id="veyra-title">VEYRA <span>AI</span></h2>
              </div>
            </div>
            <div className="veyra-header-actions">
              <button
                type="button"
                className="veyra-reset-button"
                onClick={() => setMessages([])}
                disabled={!messages.length || isLoading}
              >
                New chat
              </button>
              <button type="button" className="veyra-close-button" onClick={() => setIsOpen(false)} aria-label="Close VEYRA AI">
                ×
              </button>
            </div>
          </header>

          <div className="veyra-conversation" aria-live="polite">
            {messages.length === 0 ? (
              <div className="veyra-welcome">
                <img src="/veyra-symbol-white.png" alt="VEYRA AI" className="veyra-welcome-logo" />
                <h3>What can I help investigate?</h3>
                <p>Ask about wallets, transactions, fraud indicators, or current crypto intelligence.</p>
                <div className="veyra-starter-list">
                  {starterPrompts.map((prompt) => (
                    <button
                      type="button"
                      key={prompt.label}
                      onClick={() => sendMessage(prompt.message, Boolean(prompt.search || searchWeb))}
                      disabled={isLoading}
                    >
                      {prompt.label}
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              <div className="veyra-message-list">
                {messages.map((message) => (
                  <article key={message.id} className={`veyra-message veyra-message-${message.role}${message.isError ? " veyra-message-error" : ""}`}>
                    {message.role === "assistant" && <img src="/veyra-symbol-white.png" alt="" className="veyra-message-logo" />}
                    <div className="veyra-message-content">
                      <span className="veyra-message-label">{message.role === "assistant" ? "VEYRA AI" : "YOU"}</span>
                      <p>{message.text}</p>
                      {message.sources?.length > 0 && (
                        <div className="veyra-sources">
                          <span>Sources</span>
                          {message.sources.map((source) => (
                            <a key={source.url} href={source.url} target="_blank" rel="noreferrer">
                              {source.title || source.url}
                            </a>
                          ))}
                        </div>
                      )}
                    </div>
                  </article>
                ))}
                {isLoading && (
                  <article className="veyra-message veyra-message-assistant veyra-typing" aria-label="VEYRA AI is thinking">
                    <img src="/veyra-symbol-white.png" alt="" className="veyra-message-logo" />
                    <span /><span /><span />
                  </article>
                )}
                <div ref={messagesEndRef} />
              </div>
            )}
          </div>

          <form className="veyra-composer" onSubmit={handleSubmit}>
            <label className="veyra-search-toggle">
              <input type="checkbox" checked={searchWeb} onChange={(event) => setSearchWeb(event.target.checked)} disabled={isLoading} />
              <span>Search current web sources</span>
            </label>
            <div className="veyra-input-row">
              <textarea
                ref={inputRef}
                value={draft}
                onChange={(event) => setDraft(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Enter" && !event.shiftKey) {
                    event.preventDefault();
                    sendMessage();
                  }
                }}
                placeholder="Ask VEYRA about an investigation..."
                rows={2}
                maxLength={12000}
                disabled={isLoading}
              />
              <button type="submit" className="veyra-send-button" disabled={!draft.trim() || isLoading} aria-label="Send message to VEYRA AI">
                {isLoading ? "…" : "↑"}
              </button>
            </div>
            <p>VEYRA can be wrong. Verify important investigation findings.</p>
          </form>
        </aside>
      )}

      <button
        type="button"
        className={`veyra-launcher${isOpen ? " veyra-launcher-open" : ""}`}
        onClick={() => setIsOpen((open) => !open)}
        aria-label={isOpen ? "Close VEYRA AI" : "Open VEYRA AI"}
        aria-expanded={isOpen}
      >
        <img src="/veyra-symbol-white.png" alt="" />
        {!isOpen && <span>VEYRA AI</span>}
      </button>
    </section>
  );
}

export default VeyraAssistant;
