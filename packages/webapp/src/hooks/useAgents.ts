import { useEffect, useState, useCallback } from "react";
import type { AgentRecord, WsMessage } from "@waggle/shared";

export function useAgents(subscribe: (cb: (msg: WsMessage) => void) => () => void) {
  const [agents, setAgents] = useState<Map<string, AgentRecord>>(new Map());

  // Fetch initial snapshot via REST
  useEffect(() => {
    fetch("/api/agents")
      .then((r) => r.json())
      .then((list: AgentRecord[]) => {
        const map = new Map<string, AgentRecord>();
        for (const a of list) map.set(a.agent_id, a);
        setAgents(map);
      })
      .catch(() => {});
  }, []);

  // Subscribe to WS updates
  useEffect(() => {
    return subscribe((msg) => {
      if (msg.type === "agents:snapshot") {
        const map = new Map<string, AgentRecord>();
        for (const a of msg.agents) map.set(a.agent_id, a);
        setAgents(map);
      } else if (msg.type === "agent:update") {
        setAgents((prev) => {
          const next = new Map(prev);
          next.set(msg.agent.agent_id, msg.agent);
          return next;
        });
      } else if (msg.type === "agent:remove") {
        setAgents((prev) => {
          const next = new Map(prev);
          next.delete(msg.agent_id);
          return next;
        });
      }
    });
  }, [subscribe]);

  const agentList = useCallback(() => Array.from(agents.values()), [agents]);

  return { agents, agentList: agentList() };
}
