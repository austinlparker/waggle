/** Possible states for a swarm agent */
export type AgentState =
  | "spinning_up"
  | "idle"
  | "working"
  | "reading"
  | "writing"
  | "searching"
  | "thinking"
  | "orchestrating"
  | "monitoring"
  | "error"
  | "terminated";

/** State marker sent from PostToolUse hooks */
export interface StateMarker {
  agent_id: string;
  agent_name: string;
  state: AgentState;
  tool_name?: string;
  task_summary?: string;
  timestamp: number;
}

/** Agent record maintained in the store */
export interface AgentRecord {
  agent_id: string;
  agent_name: string;
  state: AgentState;
  tool_name?: string;
  task_summary?: string;
  last_seen: number;
  created_at: number;
  tool_calls: number;
  hex_q: number;
  hex_r: number;
}

/** Monitor message posted by the monitor agent */
export interface MonitorMessage {
  id: string;
  timestamp: number;
  severity: "info" | "warning" | "error" | "insight";
  title: string;
  body: string;
  agent_id?: string;
}

/** GitHub event from webhook */
export interface GitHubEvent {
  id: string;
  type: "pr_opened" | "pr_merged" | "pr_closed" | "issue_opened" | "issue_closed" | "push" | "comment";
  title: string;
  author: string;
  agent_id?: string;
  url?: string;
  timestamp: number;
}

/** WebSocket message types */
export type WsMessage =
  | { type: "agents:snapshot"; agents: AgentRecord[] }
  | { type: "agent:update"; agent: AgentRecord }
  | { type: "agent:remove"; agent_id: string }
  | { type: "monitor:message"; message: MonitorMessage }
  | { type: "github:event"; event: GitHubEvent }
  | { type: "stats:update"; stats: SwarmStats };

/** Aggregate swarm statistics */
export interface SwarmStats {
  active_agents: number;
  total_tool_calls: number;
  uptime_seconds: number;
  agents_by_state: Partial<Record<AgentState, number>>;
}
