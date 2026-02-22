import { WebSocketServer, WebSocket } from 'ws';
import { Server as HTTPServer } from 'http';
import { WsMessage } from '@waggle/shared';
import { getAllAgents, setBroadcast } from './store.js';

let wss: WebSocketServer;
const clients = new Set<WebSocket>();

export function setupWebSocket(httpServer: HTTPServer): void {
  wss = new WebSocketServer({ server: httpServer, path: '/ws' });

  // Wire up broadcast function for reaper notifications
  setBroadcast(broadcast);

  wss.on('connection', (ws: WebSocket) => {
    clients.add(ws);

    // Send initial snapshot of all agents
    const snapshot: WsMessage = {
      type: 'agents:snapshot',
      agents: getAllAgents(),
    };
    ws.send(JSON.stringify(snapshot));

    ws.on('close', () => {
      clients.delete(ws);
    });

    ws.on('error', (error) => {
      console.error('WebSocket error:', error);
      clients.delete(ws);
    });
  });
}

export function broadcast(message: WsMessage): void {
  const payload = JSON.stringify(message);

  clients.forEach((client) => {
    if (client.readyState === WebSocket.OPEN) {
      client.send(payload);
    }
  });
}
