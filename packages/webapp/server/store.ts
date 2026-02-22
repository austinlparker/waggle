import { AgentRecord, StateMarker, MonitorMessage, GitHubEvent, SwarmStats, AgentState, WsMessage } from '@waggle/shared';

// In-memory storage
const agents = new Map<string, AgentRecord>();
const monitorMessages: MonitorMessage[] = [];
const githubEvents: GitHubEvent[] = [];

let spiralIndex = 1; // Start at 1 to reserve (0,0) for orchestrator
const startTime = Date.now();

// Broadcast function set by ws.ts to avoid circular imports
let broadcastFn: ((message: WsMessage) => void) | null = null;

export function setBroadcast(fn: (message: WsMessage) => void): void {
  broadcastFn = fn;
}

// Hex spiral coordinate generation (axial coordinates)
function getSpiralCoords(index: number): { q: number; r: number } {
  if (index === 0) return { q: 0, r: 0 };

  // Determine which ring this index is in
  let ring = 1;
  let indexInRing = index - 1;

  while (indexInRing >= 6 * ring) {
    indexInRing -= 6 * ring;
    ring++;
  }

  // Determine which side of the hexagon and position on that side
  const sideLength = ring;
  const side = Math.floor(indexInRing / sideLength);
  const posOnSide = indexInRing % sideLength;

  // Hex directions in axial coordinates (q, r)
  const directions = [
    { q: 1, r: 0 },   // East
    { q: 0, r: 1 },   // Southeast
    { q: -1, r: 1 },  // Southwest
    { q: -1, r: 0 },  // West
    { q: 0, r: -1 },  // Northwest
    { q: 1, r: -1 },  // Northeast
  ];

  // Start at the "east" position for this ring
  let q = ring;
  let r = -ring;

  // Move to the correct side
  for (let i = 0; i < side; i++) {
    q += directions[i].q * sideLength;
    r += directions[i].r * sideLength;
  }

  // Move along the side
  q += directions[side].q * posOnSide;
  r += directions[side].r * posOnSide;

  return { q, r };
}

export function upsertAgent(marker: StateMarker): AgentRecord {
  const existing = agents.get(marker.agent_id);
  const now = Date.now();

  if (existing) {
    // Update existing agent
    existing.state = marker.state;
    existing.tool_name = marker.tool_name;
    existing.task_summary = marker.task_summary;
    existing.last_seen = now;
    existing.tool_calls++;
    return existing;
  }

  // Create new agent
  let coords: { q: number; r: number };

  // Check if this is the orchestrator (first time seeing state=orchestrating)
  if (marker.state === 'orchestrating') {
    coords = { q: 0, r: 0 };
  } else {
    coords = getSpiralCoords(spiralIndex++);
  }

  const newAgent: AgentRecord = {
    agent_id: marker.agent_id,
    agent_name: marker.agent_name,
    state: marker.state,
    tool_name: marker.tool_name,
    task_summary: marker.task_summary,
    last_seen: now,
    created_at: now,
    tool_calls: 1,
    hex_q: coords.q,
    hex_r: coords.r,
  };

  agents.set(marker.agent_id, newAgent);
  return newAgent;
}

export function getAllAgents(): AgentRecord[] {
  return Array.from(agents.values());
}

export function addMonitorMessage(message: MonitorMessage): void {
  monitorMessages.unshift(message);
  if (monitorMessages.length > 200) {
    monitorMessages.length = 200;
  }
}

export function getMonitorMessages(): MonitorMessage[] {
  return monitorMessages;
}

export function addGitHubEvent(event: GitHubEvent): void {
  githubEvents.unshift(event);
  if (githubEvents.length > 200) {
    githubEvents.length = 200;
  }
}

export function getGitHubEvents(): GitHubEvent[] {
  return githubEvents;
}

export function computeStats(): SwarmStats {
  const agentList = Array.from(agents.values());
  const totalToolCalls = agentList.reduce((sum, a) => sum + a.tool_calls, 0);
  const activeAgents = agentList.filter(a =>
    a.state !== 'idle' && a.state !== 'terminated' && a.state !== 'error'
  ).length;

  const agentsByState: Partial<Record<AgentState, number>> = {};
  for (const agent of agentList) {
    agentsByState[agent.state] = (agentsByState[agent.state] || 0) + 1;
  }

  return {
    active_agents: activeAgents,
    total_tool_calls: totalToolCalls,
    uptime_seconds: Math.floor((Date.now() - startTime) / 1000),
    agents_by_state: agentsByState,
  };
}

// Heartbeat reaper - runs every 10 seconds
setInterval(() => {
  const now = Date.now();
  const IDLE_THRESHOLD = 30_000; // 30 seconds
  const REMOVE_THRESHOLD = 120_000; // 120 seconds

  for (const [agentId, agent] of agents.entries()) {
    const timeSinceUpdate = now - agent.last_seen;

    if (timeSinceUpdate > REMOVE_THRESHOLD) {
      // Remove agent after 120s of silence
      agents.delete(agentId);
      broadcastFn?.({ type: 'agent:remove', agent_id: agentId });
    } else if (timeSinceUpdate > IDLE_THRESHOLD && agent.state !== 'idle' && agent.state !== 'terminated') {
      // Mark as idle after 30s of silence (unless already idle or terminated)
      agent.state = 'idle';
      broadcastFn?.({ type: 'agent:update', agent: agent });
    }
  }
}, 10_000);
