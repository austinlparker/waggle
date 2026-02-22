import { useState, useEffect } from "react";
import type { AgentRecord, AgentState } from "@waggle/shared";
import { STATE_COLORS } from "@waggle/shared";

interface StatsBarProps {
  agents: AgentRecord[];
  connected: boolean;
  startTime: number;
}

export function StatsBar({ agents, connected, startTime }: StatsBarProps) {
  const [now, setNow] = useState(Date.now());

  useEffect(() => {
    const interval = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(interval);
  }, []);

  const active = agents.filter((a) => a.state !== "terminated" && a.state !== "idle").length;
  const total = agents.length;
  const toolCalls = agents.reduce((sum, a) => sum + a.tool_calls, 0);
  const uptime = Math.floor((now - startTime) / 1000);
  const hrs = Math.floor(uptime / 3600);
  const mins = Math.floor((uptime % 3600) / 60);
  const secs = uptime % 60;

  // Count by state
  const byState: Partial<Record<AgentState, number>> = {};
  for (const a of agents) {
    byState[a.state] = (byState[a.state] || 0) + 1;
  }

  return (
    <div
      className="panel"
      style={{
        height: "100%",
        display: "flex",
        alignItems: "center",
        gap: 24,
        padding: "8px 16px",
      }}
    >
      <StatCard label="Active" value={active} accent="var(--accent-amber)" />
      <StatCard label="Total" value={total} accent="var(--text-muted)" />
      <StatCard label="Tool Calls" value={toolCalls} accent="var(--accent-blue)" />
      <StatCard
        label="Uptime"
        value={`${hrs}:${mins.toString().padStart(2, "0")}:${secs.toString().padStart(2, "0")}`}
        accent="var(--accent-emerald)"
      />

      <div style={{ flex: 1 }} />

      {/* State dots */}
      <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
        {(Object.entries(byState) as [AgentState, number][]).map(([state, count]) => (
          <div key={state} style={{ display: "flex", alignItems: "center", gap: 4 }}>
            <div
              style={{
                width: 8,
                height: 8,
                borderRadius: "50%",
                background: STATE_COLORS[state],
              }}
            />
            <span style={{ fontSize: 10, color: "var(--text-muted)" }}>
              {count} {state}
            </span>
          </div>
        ))}
      </div>

      {/* Connection indicator */}
      <div style={{ display: "flex", alignItems: "center", gap: 4 }}>
        <div
          style={{
            width: 8,
            height: 8,
            borderRadius: "50%",
            background: connected ? "var(--accent-emerald)" : "var(--accent-red)",
          }}
        />
        <span style={{ fontSize: 10, color: "var(--text-dim)" }}>
          {connected ? "Connected" : "Reconnecting..."}
        </span>
      </div>
    </div>
  );
}

function StatCard({ label, value, accent }: { label: string; value: string | number; accent: string }) {
  return (
    <div>
      <div style={{ fontSize: 10, color: "var(--text-dim)", textTransform: "uppercase", letterSpacing: "0.05em" }}>
        {label}
      </div>
      <div style={{ fontSize: 22, fontWeight: 700, fontVariantNumeric: "tabular-nums", color: accent }}>{value}</div>
    </div>
  );
}
