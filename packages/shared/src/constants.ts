import type { AgentState } from "./types.js";

/** Colors for each agent state (hex strings for PixiJS) */
export const STATE_COLORS: Record<AgentState, string> = {
  spinning_up: "#818cf8",  // indigo
  idle: "#6b7280",          // gray
  working: "#f59e0b",       // amber
  reading: "#3b82f6",       // blue
  writing: "#10b981",       // emerald
  searching: "#8b5cf6",     // violet
  thinking: "#ec4899",      // pink
  orchestrating: "#f97316", // orange
  monitoring: "#06b6d4",    // cyan
  error: "#ef4444",         // red
  terminated: "#374151",    // dark gray
};

/** API path constants */
export const API = {
  STATE: "/api/state",
  AGENTS: "/api/agents",
  MONITOR: "/api/monitor",
  MONITOR_MESSAGES: "/api/monitor/messages",
  GITHUB_WEBHOOK: "/api/github/webhook",
  GITHUB_EVENTS: "/api/github/events",
  HONEYCOMB_QUERY: "/api/honeycomb/query",
  HONEYCOMB_RUN: "/api/honeycomb/run",
} as const;

/** Timing constants (milliseconds) */
export const HEARTBEAT_TIMEOUT = 30_000;
export const REAPER_INTERVAL = 10_000;
export const REMOVE_AFTER = 120_000;
export const WS_RECONNECT_BASE = 1_000;
export const WS_RECONNECT_MAX = 10_000;
export const STATS_INTERVAL = 5_000;

/** Max items kept in capped arrays */
export const MAX_MONITOR_MESSAGES = 200;
export const MAX_GITHUB_EVENTS = 200;

/** Map tool names to agent states */
export function classifyTool(toolName: string): AgentState {
  const lower = toolName.toLowerCase();
  if (lower.includes("read") || lower === "cat" || lower === "glob") return "reading";
  if (lower.includes("write") || lower.includes("edit") || lower === "notebookedit") return "writing";
  if (lower.includes("grep") || lower.includes("search") || lower.includes("find")) return "searching";
  if (lower.includes("bash") || lower.includes("exec")) return "working";
  if (lower.includes("task") || lower.includes("spawn")) return "orchestrating";
  if (lower === "think" || lower === "plan") return "thinking";
  return "working";
}

/** Server port */
export const PORT = 8080;
