import { Router } from 'express';
import { StateMarker } from '@waggle/shared';
import { upsertAgent, getAllAgents } from '../store.js';
import { broadcast } from '../ws.js';

const router = Router();

router.post('/api/state', (req, res) => {
  const marker = req.body as StateMarker;
  const agent = upsertAgent(marker);

  broadcast({
    type: 'agent:update',
    agent,
  });

  res.status(200).json({ success: true });
});

router.get('/api/agents', (req, res) => {
  res.json(getAllAgents());
});

export default router;
