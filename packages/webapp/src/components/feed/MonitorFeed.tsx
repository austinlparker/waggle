import { useEffect, useRef } from "react";
import type { MonitorMessage } from "@waggle/shared";

interface MonitorFeedProps {
  messages: MonitorMessage[];
}

const severityColors: Record<string, string> = {
  info: "var(--accent-blue)",
  warning: "var(--accent-amber)",
  error: "var(--accent-red)",
  insight: "var(--accent-purple)",
};

export function MonitorFeed({ messages }: MonitorFeedProps) {
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages.length]);

  return (
    <div className="panel" style={{ height: "100%", display: "flex", flexDirection: "column" }}>
      <div className="panel-header">Monitor Feed</div>
      <div ref={scrollRef} style={{ flex: 1, overflowY: "auto" }}>
        {messages.length === 0 ? (
          <div style={{ color: "var(--text-dim)", fontSize: 11, padding: "8px 0" }}>
            Waiting for monitor data...
          </div>
        ) : (
          messages.map((msg) => (
            <div
              key={msg.id}
              style={{
                borderLeft: `3px solid ${severityColors[msg.severity] || severityColors.info}`,
                padding: "6px 8px",
                marginBottom: 6,
                background: "var(--bg-card)",
                borderRadius: "0 4px 4px 0",
              }}
            >
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 2 }}>
                <span style={{ fontSize: 11, fontWeight: 600 }}>{msg.title}</span>
                <span style={{ fontSize: 9, color: "var(--text-dim)" }}>
                  {new Date(msg.timestamp).toLocaleTimeString()}
                </span>
              </div>
              <div style={{ fontSize: 11, color: "var(--text-muted)" }}>{msg.body}</div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
