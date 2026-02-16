import { Router } from 'express';
import { v4 as uuidv4 } from 'uuid';
import { GitHubEvent } from '@waggle/shared';
import { addGitHubEvent, getGitHubEvents } from '../store.js';
import { broadcast } from '../ws.js';

const router = Router();

router.post('/api/github/webhook', (req, res) => {
  const payload = req.body;
  const eventTypeHeader = req.headers['x-github-event'] as string || 'unknown';

  // Map GitHub event types to our type
  let eventType: GitHubEvent['type'] = 'comment';
  let title = '';
  let author = '';
  let url = '';

  switch (eventTypeHeader) {
    case 'pull_request':
      if (payload.action === 'opened') eventType = 'pr_opened';
      else if (payload.action === 'closed' && payload.pull_request?.merged) eventType = 'pr_merged';
      else if (payload.action === 'closed') eventType = 'pr_closed';
      title = payload.pull_request?.title || '';
      author = payload.pull_request?.user?.login || '';
      url = payload.pull_request?.html_url || '';
      break;
    case 'issues':
      if (payload.action === 'opened') eventType = 'issue_opened';
      else if (payload.action === 'closed') eventType = 'issue_closed';
      title = payload.issue?.title || '';
      author = payload.issue?.user?.login || '';
      url = payload.issue?.html_url || '';
      break;
    case 'push':
      eventType = 'push';
      title = payload.commits?.[0]?.message || 'Push';
      author = payload.pusher?.name || '';
      url = payload.compare || '';
      break;
    case 'issue_comment':
    case 'pull_request_review_comment':
      eventType = 'comment';
      title = payload.comment?.body?.substring(0, 100) || 'Comment';
      author = payload.comment?.user?.login || '';
      url = payload.comment?.html_url || '';
      break;
  }

  const event: GitHubEvent = {
    id: uuidv4(),
    type: eventType,
    title,
    author,
    url,
    timestamp: Date.now(),
  };

  addGitHubEvent(event);

  broadcast({
    type: 'github:event',
    event,
  });

  res.status(200).json({ success: true });
});

router.get('/api/github/events', (req, res) => {
  res.json(getGitHubEvents());
});

export default router;
