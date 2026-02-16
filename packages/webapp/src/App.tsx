import { useState, useMemo } from "react";
import { useWebSocket } from "./hooks/useWebSocket.js";
import { useAgents } from "./hooks/useAgents.js";
import { useMonitor } from "./hooks/useMonitor.js";
import { useGitHub } from "./hooks/useGitHub.js";
import { HiveCanvas } from "./components/canvas/HiveCanvas.js";
import { DeepInspection } from "./components/panels/DeepInspection.js";
import { MonitorFeed } from "./components/feed/MonitorFeed.js";
import { GitHubFeed } from "./components/feed/GitHubFeed.js";
import { StatsBar } from "./components/stats/StatsBar.js";

const startTime = Date.now();

export function App() {
  const { subscribe, connected } = useWebSocket();
  const { agents, agentList } = useAgents(subscribe);
  const { messages } = useMonitor(subscribe);
  const { events } = useGitHub(subscribe);
  const [selectedAgent, setSelectedAgent] = useState<string | null>(null);

  const selected = selectedAgent ? agents.get(selectedAgent) ?? null : null;

  return (
    <div
      style={{
        display: "grid",
        gridTemplateColumns: "280px 1fr 320px",
        gridTemplateRows: "1fr 140px",
        height: "100vh",
        gap: 8,
        padding: 8,
      }}
    >
      {/* Left sidebar */}
      <div style={{ display: "flex", flexDirection: "column", gap: 8, gridRow: "1 / 2" }}>
        <div style={{ flex: 1 }}>
          <MonitorFeed messages={messages} />
        </div>
        <div style={{ flex: 1 }}>
          <GitHubFeed events={events} />
        </div>
      </div>

      {/* Center canvas */}
      <div style={{ gridRow: "1 / 2", position: "relative", overflow: "hidden", borderRadius: 8 }}>
        <HiveCanvas
          agents={agentList}
          selectedAgent={selectedAgent}
          onSelectAgent={setSelectedAgent}
        />
      </div>

      {/* Right sidebar */}
      <div style={{ gridRow: "1 / 2" }}>
        <DeepInspection agent={selected} onClose={() => setSelectedAgent(null)} />
      </div>

      {/* Bottom stats bar */}
      <div style={{ gridColumn: "1 / -1" }}>
        <StatsBar agents={agentList} connected={connected} startTime={startTime} />
      </div>
    </div>
  );
}
