import { Router } from 'express';
import { v4 as uuidv4 } from 'uuid';
import { GitHubEvent } from '@waggle/shared';
import { addGitHubEvent, getGitHubEvents } from '../store.js';
import { broadcast } from '../ws.js';

const router = Router();

const GITHUB_TOKEN = process.env.GITHUB_TOKEN || '';
const GITHUB_REPO = process.env.GITHUB_REPO || 'austinlparker/waggle';

// Poll GitHub for recent events every 30s
let lastEtag = '';
let pollerStarted = false;

function startGitHubPoller() {
  if (pollerStarted || !GITHUB_TOKEN) return;
  pollerStarted = true;

  const poll = async () => {
    try {
      const headers: Record<string, string> = {
        Authorization: `Bearer ${GITHUB_TOKEN}`,
        Accept: 'application/vnd.github+json',
      };
      if (lastEtag) headers['If-None-Match'] = lastEtag;

      const res = await fetch(`https://api.github.com/repos/${GITHUB_REPO}/events?per_page=10`, { headers });
      if (res.status === 304) return; // No new events
      if (!res.ok) return;

      const etag = res.headers.get('etag');
      if (etag) lastEtag = etag;

      const events: any[] = await res.json();
      const existingIds = new Set(getGitHubEvents().map(e => e.id));

      for (const ev of events.reverse()) {
        if (existingIds.has(ev.id)) continue;

        let eventType: GitHubEvent['type'] = 'push';
        let title = '';
        let author = ev.actor?.login || '';
        let url = '';

        switch (ev.type) {
          case 'PullRequestEvent': {
            eventType = ev.payload?.action === 'opened' ? 'pr_opened'
              : ev.payload?.action === 'closed' && ev.payload?.pull_request?.merged ? 'pr_merged'
              : ev.payload?.action === 'closed' ? 'pr_closed' : 'pr_opened';
            title = ev.payload?.pull_request?.title || '';
            url = ev.payload?.pull_request?.html_url || '';
            // Events API often returns minimal PR payload; fetch full PR if title is missing
            if (!title && ev.payload?.number) {
              try {
                const prRes = await fetch(`https://api.github.com/repos/${GITHUB_REPO}/pulls/${ev.payload.number}`, {
                  headers: { Authorization: `Bearer ${GITHUB_TOKEN}`, Accept: 'application/vnd.github+json' },
                });
                if (prRes.ok) {
                  const prData = await prRes.json();
                  title = prData.title || `PR #${ev.payload.number}`;
                  url = prData.html_url || url;
                }
              } catch { /* use fallback */ }
              if (!title) title = `PR #${ev.payload.number}`;
            }
            break;
          }
          case 'IssuesEvent':
            eventType = ev.payload?.action === 'opened' ? 'issue_opened' : 'issue_closed';
            title = ev.payload?.issue?.title || '';
            url = ev.payload?.issue?.html_url || '';
            break;
          case 'PushEvent':
            eventType = 'push';
            title = ev.payload?.commits?.[0]?.message || `Push to ${ev.payload?.ref}`;
            url = `https://github.com/${GITHUB_REPO}/compare/${ev.payload?.before?.slice(0,7)}...${ev.payload?.head?.slice(0,7)}`;
            break;
          case 'IssueCommentEvent':
          case 'PullRequestReviewCommentEvent':
            eventType = 'comment';
            title = ev.payload?.comment?.body?.substring(0, 100) || 'Comment';
            url = ev.payload?.comment?.html_url || '';
            break;
          case 'CreateEvent':
            eventType = 'push'; // Branch/tag creation
            title = `Created ${ev.payload?.ref_type || 'ref'}: ${ev.payload?.ref || ''}`;
            break;
          default:
            continue;
        }

        const event: GitHubEvent = {
          id: ev.id,
          type: eventType,
          title,
          author,
          url,
          timestamp: new Date(ev.created_at).getTime(),
        };

        addGitHubEvent(event);
        broadcast({ type: 'github:event', event });
      }
    } catch (err) {
      console.error('GitHub poll error:', err);
    }
  };

  // Poll immediately, then every 30 seconds
  poll();
  setInterval(poll, 30_000);
}

// Start poller on import
startGitHubPoller();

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
