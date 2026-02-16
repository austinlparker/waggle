import express from 'express';
import cors from 'cors';
import { createServer } from 'http';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import { existsSync } from 'fs';
import { PORT } from '@waggle/shared';
import { setupWebSocket } from './ws.js';
import stateRouter from './routes/state.js';
import monitorRouter from './routes/monitor.js';
import githubRouter from './routes/github.js';
import honeycombRouter from './routes/honeycomb.js';
import { computeStats } from './store.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

const app = express();

// Middleware
app.use(cors());
app.use(express.json());

// Mount routers
app.use(stateRouter);
app.use(monitorRouter);
app.use(githubRouter);
app.use(honeycombRouter);

// Stats endpoint
app.get('/api/stats', (req, res) => {
  res.json(computeStats());
});

// Serve static files in production (if dist exists)
const distPath = join(__dirname, '..', 'dist');
if (existsSync(distPath)) {
  app.use(express.static(distPath));

  // SPA fallback
  app.get('*', (req, res) => {
    res.sendFile(join(distPath, 'index.html'));
  });
}

// Create HTTP server and attach WebSocket
const httpServer = createServer(app);
setupWebSocket(httpServer);

// Start server
httpServer.listen(PORT, () => {
  console.log(`🐝 Waggle server running on http://localhost:${PORT}`);
  console.log(`   WebSocket endpoint: ws://localhost:${PORT}`);
});
