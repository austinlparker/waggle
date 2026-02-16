#!/usr/bin/env node
/**
 * Agent Simulator — creates fake agents posting state updates
 * to the webapp API for frontend development and testing.
 */

import type { StateMarker, MonitorMessage } from "@waggle/shared";
import { classifyTool } from "@waggle/shared";

// ANSI color codes
const C = {
  reset: "\x1b[0m",
  bold: "\x1b[1m",
  red: "\x1b[31m",
  green: "\x1b[32m",
  yellow: "\x1b[33m",
  blue: "\x1b[34m",
  magenta: "\x1b[35m",
  cyan: "\x1b[36m",
};

const NATO = [
  "alpha", "bravo", "charlie", "delta", "echo", "foxtrot",
  "golf", "hotel", "india", "juliet", "kilo", "lima",
];

const TOOLS = ["Read", "Write", "Bash", "Grep", "Edit", "Search", "Think", "Glob"];

function random(min: number, max: number) {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}
function pick<T>(arr: T[]): T {
  return arr[random(0, arr.length - 1)];
}
function sleep(ms: number) {
  return new Promise<void>((r) => setTimeout(r, ms));
}

function parseArgs() {
  const args = process.argv.slice(2);
  const cfg = { url: "http://localhost:8080", agents: 6, interval: 2000 };
  for (let i = 0; i < args.length; i++) {
    if (args[i] === "--url" && args[i + 1]) { cfg.url = args[++i]; }
    else if (args[i] === "--agents" && args[i + 1]) { cfg.agents = parseInt(args[++i], 10); }
    else if (args[i] === "--interval" && args[i + 1]) { cfg.interval = parseInt(args[++i], 10); }
  }
  return cfg;
}

interface SimAgent {
  id: string;
  name: string;
  state: StateMarker["state"];
  tool?: string;
  color: string;
  workStart?: number;
}

class Simulator {
  private url: string;
  private maxAgents: number;
  private interval: number;
  private agents = new Map<string, SimAgent>();
  private running = false;
  private natoIdx = 0;
  private monitorTimer?: ReturnType<typeof setInterval>;
  private colors = [C.cyan, C.magenta, C.yellow, C.green, C.blue];

  constructor(url: string, maxAgents: number, interval: number) {
    this.url = url;
    this.maxAgents = maxAgents;
    this.interval = interval;
  }

  async start() {
    this.running = true;
    console.log(`${C.blue}Starting simulator: ${this.maxAgents} agents → ${this.url}${C.reset}\n`);

    await this.spawn("orchestrator", "orchestrator", "orchestrating");

    for (let i = 0; i < this.maxAgents - 1; i++) {
      const name = `worker-${NATO[this.natoIdx++ % NATO.length]}`;
      await this.spawn(name, name, "spinning_up");
      // Transition to working after delay
      setTimeout(() => this.activate(name), random(2000, 3000));
      await sleep(400);
    }

    this.startMonitorLoop();

    while (this.running) {
      await this.tick();
      await sleep(this.interval);
    }
  }

  private async spawn(id: string, name: string, state: StateMarker["state"]) {
    const agent: SimAgent = { id, name, state, color: pick(this.colors) };
    this.agents.set(id, agent);
    this.log(agent, `spawned [${state}]`);
    await this.postState(agent);
  }

  private async activate(id: string) {
    const agent = this.agents.get(id);
    if (!agent || agent.state !== "spinning_up") return;
    agent.state = "working";
    agent.workStart = Date.now();
    this.log(agent, "now working");
    await this.postState(agent);
  }

  private async tick() {
    for (const agent of this.agents.values()) {
      if (agent.id === "orchestrator") continue;
      if (agent.state === "spinning_up" || agent.state === "terminated") continue;

      // Pick a random tool
      const tool = pick(TOOLS);
      agent.tool = tool;
      agent.state = classifyTool(tool);
      this.log(agent, `→ ${C.bold}${tool}${C.reset}`);
      await this.postState(agent);

      // Maybe terminate after 30-60s of work
      if (agent.workStart && Date.now() - agent.workStart > random(30000, 60000) && Math.random() < 0.2) {
        agent.state = "terminated";
        this.log(agent, `${C.red}terminated${C.reset}`);
        await this.postState(agent);
        this.agents.delete(agent.id);

        // Replace after a delay
        if (this.running && this.agents.size < this.maxAgents) {
          setTimeout(async () => {
            if (!this.running) return;
            const name = `worker-${NATO[this.natoIdx++ % NATO.length]}`;
            await this.spawn(name, name, "spinning_up");
            setTimeout(() => this.activate(name), random(2000, 3000));
          }, random(2000, 5000));
        }
      }
    }
  }

  private async postState(agent: SimAgent) {
    const marker: StateMarker = {
      agent_id: agent.id,
      agent_name: agent.name,
      state: agent.state,
      tool_name: agent.tool,
      timestamp: Date.now(),
    };
    try {
      await fetch(`${this.url}/api/state`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(marker),
      });
    } catch {
      // server may not be up yet
    }
  }

  private startMonitorLoop() {
    const msgs = [
      { title: "Swarm Health", body: "All agents nominal", severity: "info" as const },
      { title: "Token Usage", body: "Trending upward for active workers", severity: "info" as const },
      { title: "Response Time", body: "P95 within normal range (2.3s)", severity: "info" as const },
      { title: "Error Spike", body: "Elevated error rate in worker pool", severity: "warning" as const },
      { title: "Cost Alert", body: "Projected cost exceeding budget", severity: "warning" as const },
      { title: "Pattern Detected", body: "Workers converging on similar solutions", severity: "insight" as const },
    ];

    setTimeout(() => {
      this.sendMonitor(pick(msgs));
      this.monitorTimer = setInterval(() => {
        if (this.running) this.sendMonitor(pick(msgs));
      }, random(10000, 15000));
    }, 5000);
  }

  private async sendMonitor(msg: { title: string; body: string; severity: MonitorMessage["severity"] }) {
    const monitorMsg: MonitorMessage = {
      id: `sim-${Date.now()}-${random(0, 999)}`,
      timestamp: Date.now(),
      severity: msg.severity,
      title: msg.title,
      body: msg.body,
    };
    console.log(`  ${C.blue}[monitor]${C.reset} ${msg.title}: ${msg.body}`);
    try {
      await fetch(`${this.url}/api/monitor`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(monitorMsg),
      });
    } catch { /* ignore */ }
  }

  private log(agent: SimAgent, msg: string) {
    console.log(`${agent.color}${C.bold}[${agent.name}]${C.reset} ${msg}`);
  }

  async shutdown() {
    if (!this.running) return;
    this.running = false;
    if (this.monitorTimer) clearInterval(this.monitorTimer);
    console.log(`\n${C.yellow}Shutting down...${C.reset}`);
    for (const agent of this.agents.values()) {
      agent.state = "terminated";
      await this.postState(agent);
    }
    console.log(`${C.green}Done.${C.reset}`);
    process.exit(0);
  }
}

const cfg = parseArgs();
const sim = new Simulator(cfg.url, cfg.agents, cfg.interval);
process.on("SIGINT", () => sim.shutdown());
sim.start().catch((e) => { console.error(e); process.exit(1); });
