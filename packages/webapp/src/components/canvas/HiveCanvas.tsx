import { useEffect, useRef, useCallback, useState } from "react";
import { Application, Container, Graphics, Text, TextStyle, FederatedPointerEvent } from "pixi.js";
import type { AgentRecord } from "@waggle/shared";
import { STATE_COLORS } from "@waggle/shared";
import { hexToPixel, hexVertices, HEX_SIZE } from "./HexGrid.js";

interface HiveCanvasProps {
  agents: AgentRecord[];
  selectedAgent: string | null;
  onSelectAgent: (id: string | null) => void;
}

function colorToHex(color: string): number {
  return parseInt(color.replace("#", ""), 16);
}

const nameTextStyle = new TextStyle({
  fontFamily: "JetBrains Mono, monospace",
  fontSize: 11,
  fill: "#e5e7eb",
  align: "center",
});

const stateTextStyle = new TextStyle({
  fontFamily: "JetBrains Mono, monospace",
  fontSize: 9,
  fill: "#9ca3af",
  align: "center",
});

function drawBeeGraphics(g: Graphics, stateColor: number, elapsed: number) {
  g.clear();
  const bodyColor = 0xf59e0b;
  const stripeColor = 0x1f2937;
  // Abdomen
  g.circle(0, 8, 10);
  g.fill(bodyColor);
  g.rect(-10, 5, 20, 3);
  g.fill(stripeColor);
  // Thorax
  g.circle(0, -2, 8);
  g.fill(bodyColor);
  // Head
  g.circle(0, -12, 6);
  g.fill(bodyColor);
  // Eyes
  g.circle(-3, -14, 2);
  g.fill(0x111827);
  g.circle(3, -14, 2);
  g.fill(0x111827);
  // Wings
  const wingFlutter = Math.sin(elapsed * 12) * 0.3;
  g.moveTo(0, -4);
  g.lineTo(-16 + wingFlutter * 8, -18);
  g.lineTo(-6, -8);
  g.fill({ color: 0xffffff, alpha: 0.3 });
  g.moveTo(0, -4);
  g.lineTo(16 - wingFlutter * 8, -18);
  g.lineTo(6, -8);
  g.fill({ color: 0xffffff, alpha: 0.3 });
}

function drawHexGraphics(g: Graphics, stateColor: number, selected: boolean) {
  g.clear();
  const verts = hexVertices(HEX_SIZE);
  g.poly(verts);
  g.fill({ color: stateColor, alpha: 0.2 });
  g.poly(verts);
  g.stroke({ color: stateColor, width: selected ? 3 : 2, alpha: selected ? 1.0 : 0.7 });
}

interface BeeNode {
  container: Container;
  hexGfx: Graphics;
  beeGfx: Graphics;
  nameText: Text;
  stateText: Text;
  agentId: string;
}

export function HiveCanvas({ agents, selectedAgent, onSelectAgent }: HiveCanvasProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const appRef = useRef<Application | null>(null);
  const worldRef = useRef<Container | null>(null);
  const beesRef = useRef<Map<string, BeeNode>>(new Map());
  const elapsedRef = useRef(0);
  const agentsRef = useRef(agents);
  const selectedRef = useRef(selectedAgent);
  const onSelectRef = useRef(onSelectAgent);
  agentsRef.current = agents;
  selectedRef.current = selectedAgent;
  onSelectRef.current = onSelectAgent;

  // Initialize PixiJS
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const app = new Application();
    let cancelled = false;

    app.init({
      background: 0x0a0e17,
      antialias: true,
      autoDensity: true,
      resolution: window.devicePixelRatio || 1,
      resizeTo: el,
    }).then(() => {
      if (cancelled) { app.destroy(); return; }
      el.appendChild(app.canvas as HTMLCanvasElement);
      appRef.current = app;

      const world = new Container();
      worldRef.current = world;
      app.stage.addChild(world);

      // Animation loop
      app.ticker.add((ticker) => {
        elapsedRef.current += ticker.deltaTime / 60;
        const elapsed = elapsedRef.current;
        const currentAgents = agentsRef.current;
        const bees = beesRef.current;
        const w = app.screen.width;
        const h = app.screen.height;
        world.x = w / 2;
        world.y = h / 2;

        // Sync bee nodes with agents
        const currentIds = new Set(currentAgents.map((a) => a.agent_id));

        // Remove stale bees
        for (const [id, bee] of bees) {
          if (!currentIds.has(id)) {
            world.removeChild(bee.container);
            bee.container.destroy({ children: true });
            bees.delete(id);
          }
        }

        // Add/update bees
        for (const agent of currentAgents) {
          let bee = bees.get(agent.agent_id);
          if (!bee) {
            // Create new bee
            const c = new Container();
            c.eventMode = "static";
            c.cursor = "pointer";
            const agentId = agent.agent_id;
            c.on("pointertap", () => {
              onSelectRef.current(selectedRef.current === agentId ? null : agentId);
            });

            const hexGfx = new Graphics();
            const beeGfx = new Graphics();
            const nameText = new Text({ text: agent.agent_name, style: nameTextStyle });
            nameText.anchor.set(0.5);
            nameText.y = HEX_SIZE * 0.65;
            const stateText = new Text({ text: agent.state, style: stateTextStyle });
            stateText.anchor.set(0.5);
            stateText.y = HEX_SIZE * 0.82;

            c.addChild(hexGfx, beeGfx, nameText, stateText);
            world.addChild(c);
            bee = { container: c, hexGfx, beeGfx, nameText, stateText, agentId: agent.agent_id };
            bees.set(agent.agent_id, bee);
          }

          // Update position
          const pos = hexToPixel(agent.hex_q, agent.hex_r, HEX_SIZE);
          const bobY = Math.sin(elapsed * 2 + agent.hex_q * 0.5 + agent.hex_r * 0.7) * 3;
          bee.container.x = pos.x;
          bee.container.y = pos.y + bobY;

          // Update visuals
          const stateColor = colorToHex(STATE_COLORS[agent.state] || STATE_COLORS.idle);
          const isSelected = selectedRef.current === agent.agent_id;
          drawHexGraphics(bee.hexGfx, stateColor, isSelected);
          drawBeeGraphics(bee.beeGfx, stateColor, elapsed);
          bee.nameText.text = agent.agent_name;
          bee.stateText.text = agent.state;
        }
      });
    });

    return () => {
      cancelled = true;
      beesRef.current.clear();
      if (appRef.current) {
        appRef.current.destroy(true);
        appRef.current = null;
      }
    };
  }, []);

  return <div ref={containerRef} style={{ width: "100%", height: "100%", position: "relative" }} />;
}
