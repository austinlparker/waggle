import type { AgentRecord } from "@waggle/shared";
import { STATE_COLORS } from "@waggle/shared";

interface DeepInspectionProps {
  agent: AgentRecord | null;
  onClose: () => void;
}

export function DeepInspection({ agent, onClose }: DeepInspectionProps) {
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
  const uptime = Math.floor((Date.now() - agent.created_at) / 1000);
  const mins = Math.floor(uptime / 60);
  const secs = uptime % 60;

  return (
    <div className="panel" style={{ height: "100%", position: "relative" }}>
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
        <div style={{ fontSize: 10, color: "var(--text-dim)", textAlign: "center" }}>
          Honeycomb trace data will appear here
        </div>
      </div>
    </div>
  );
}
