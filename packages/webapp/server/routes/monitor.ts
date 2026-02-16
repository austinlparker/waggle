import { Router } from 'express';
import { v4 as uuidv4 } from 'uuid';
import { MonitorMessage } from '@waggle/shared';
import { addMonitorMessage, getMonitorMessages } from '../store.js';
import { broadcast } from '../ws.js';

const router = Router();

router.post('/api/monitor', (req, res) => {
  const message = req.body as MonitorMessage;

  // Generate id and timestamp if missing
  if (!message.id) {
    message.id = uuidv4();
  }
  if (!message.timestamp) {
    message.timestamp = Date.now();
  }

  addMonitorMessage(message);

  broadcast({
    type: 'monitor:message',
    message,
  });

  res.status(200).json({ success: true });
});

router.get('/api/monitor/messages', (req, res) => {
  res.json(getMonitorMessages());
});

export default router;
