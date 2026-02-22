import { useState, useEffect } from "react";
import type { AgentRecord } from "@waggle/shared";
import { STATE_COLORS } from "@waggle/shared";

interface DeepInspectionProps {
  agent: AgentRecord | null;
  onClose: () => void;
}

interface HoneycombTrace {
  tool_name: string;
  count: number;
  avg_duration_ms: number;
}

export function DeepInspection({ agent, onClose }: DeepInspectionProps) {
  const [traces, setTraces] = useState<HoneycombTrace[]>([]);
  const [traceLoading, setTraceLoading] = useState(false);
  const [traceError, setTraceError] = useState<string | null>(null);
  const [now, setNow] = useState(Date.now());

  useEffect(() => {
    const interval = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(interval);
  }, []);

  useEffect(() => {
    if (!agent) {
      setTraces([]);
      setTraceError(null);
      return;
    }

    let cancelled = false;
    setTraceLoading(true);
    setTraceError(null);

    fetch("/api/honeycomb/run", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        dataset: "claude-code",
        calculations: [
          { op: "COUNT" },
          { op: "AVG", column: "duration_ms" },
        ],
        breakdowns: ["name"],
        filters: [
          { column: "service.name", op: "=", value: "waggle-worker" },
        ],
        time_range: 3600,
      }),
    })
      .then((r) => {
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        return r.json();
      })
      .then((data) => {
        if (cancelled) return;
        const results = data?.data?.results || [];
        const parsed: HoneycombTrace[] = results
          .filter((r: any) => r.data?.name)
          .map((r: any) => ({
            tool_name: r.data.name,
            count: r.data["COUNT"] || 0,
            avg_duration_ms: Math.round(r.data["AVG(duration_ms)"] || 0),
          }))
          .sort((a: HoneycombTrace, b: HoneycombTrace) => b.count - a.count)
          .slice(0, 8);
        setTraces(parsed);
        setTraceLoading(false);
      })
      .catch((err) => {
        if (cancelled) return;
        setTraceError(err.message);
        setTraceLoading(false);
      });

    return () => { cancelled = true; };
  }, [agent?.agent_id]);

  if (!agent) {
    return (
      <div className="panel" style={{ height: "100%", display: "flex", alignItems: "center", justifyContent: "center" }}>
        <p style={{ color: "var(--text-dim)", fontSize: 12, textAlign: "center" }}>
          Click a bee to inspect
        </p>
      </div>
    );
  }

  const stateColor = STATE_COLORS[agent.state] || STATE_COLORS.idle;
  const uptime = Math.floor((now - agent.created_at) / 1000);
  const mins = Math.floor(uptime / 60);
  const secs = uptime % 60;

  return (
    <div className="panel" style={{ height: "100%", position: "relative", overflow: "auto" }}>
      <button
        onClick={onClose}
        style={{
          position: "absolute",
          top: 8,
          right: 8,
          background: "none",
          border: "none",
          color: "var(--text-muted)",
          cursor: "pointer",
          fontSize: 16,
          padding: 4,
        }}
      >
        x
      </button>

      <div className="panel-header">Agent Details</div>

      <div style={{ marginBottom: 12 }}>
        <div style={{ fontSize: 16, fontWeight: 700, marginBottom: 4 }}>{agent.agent_name}</div>
        <span
          className="badge"
          style={{ background: stateColor + "33", color: stateColor, border: `1px solid ${stateColor}55` }}
        >
          {agent.state}
        </span>
      </div>

      {agent.task_summary && (
        <div style={{ marginBottom: 12 }}>
          <div style={{ fontSize: 10, color: "var(--text-muted)", marginBottom: 2 }}>Task</div>
          <div style={{ fontSize: 12 }}>{agent.task_summary}</div>
        </div>
      )}

      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8, marginBottom: 16 }}>
        <div style={{ background: "var(--bg-card)", borderRadius: 6, padding: 8 }}>
          <div style={{ fontSize: 10, color: "var(--text-muted)" }}>Tool Calls</div>
          <div style={{ fontSize: 20, fontWeight: 700, fontVariantNumeric: "tabular-nums" }}>{agent.tool_calls}</div>
        </div>
        <div style={{ background: "var(--bg-card)", borderRadius: 6, padding: 8 }}>
          <div style={{ fontSize: 10, color: "var(--text-muted)" }}>Uptime</div>
          <div style={{ fontSize: 20, fontWeight: 700, fontVariantNumeric: "tabular-nums" }}>
            {mins}:{secs.toString().padStart(2, "0")}
          </div>
        </div>
      </div>

      {agent.tool_name && (
        <div style={{ marginBottom: 12 }}>
          <div style={{ fontSize: 10, color: "var(--text-muted)", marginBottom: 2 }}>Last Tool</div>
          <code style={{ fontSize: 12, color: "var(--accent-amber)" }}>{agent.tool_name}</code>
        </div>
      )}

      <div style={{ borderTop: "1px solid var(--border)", paddingTop: 12, marginTop: 12 }}>
        <div className="panel-header" style={{ marginBottom: 8 }}>Honeycomb Telemetry</div>
        {traceLoading && (
          <div style={{ fontSize: 11, color: "var(--text-dim)", textAlign: "center" }}>
            Querying Honeycomb...
          </div>
        )}
        {traceError && (
          <div style={{ fontSize: 11, color: "var(--accent-red)", textAlign: "center" }}>
            {traceError}
          </div>
        )}
        {!traceLoading && !traceError && traces.length === 0 && (
          <div style={{ fontSize: 11, color: "var(--text-dim)", textAlign: "center" }}>
            No trace data available
          </div>
        )}
        {traces.length > 0 && (
          <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
            {traces.map((t) => (
              <div
                key={t.tool_name}
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  fontSize: 11,
                  padding: "4px 6px",
                  background: "var(--bg-card)",
                  borderRadius: 4,
                }}
              >
                <code style={{ color: "var(--accent-cyan)" }}>{t.tool_name}</code>
                <span style={{ color: "var(--text-muted)" }}>
                  {t.count}x / {t.avg_duration_ms}ms
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
