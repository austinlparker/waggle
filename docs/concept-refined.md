# waggle - agentic observability with honeycomb

waggle is a web-based visualization tool that makes the work of AI agent swarms legible to humans. it renders agents as actors (techno-bees) in a 2d space, with live status, and provides on-demand deep inspection of any agent's activity through honeycomb queries. the intent is to answer "what are my agents doing right now?" at a glance, and "what did this agent actually do?" on click.

inspiration: [strongdm factory](https://factory.strongdm.ai/) - particularly their event-driven observability model and live visualization of agent state. also, the broader question of how organizations will monitor and understand autonomous AI work at scale.

## validated assumptions

the following were tested experimentally on 2026-02-13:

**sprite concurrency**: multiple `sprite exec` calls run in true parallel on a single sprite. three concurrent commands each sleeping 2s completed in 2.4s wall time. sprite creation takes ~0.4s. this confirms the orchestrator can manage multiple workers via concurrent `sprite exec` calls.

**OTel pipeline**: claude code's built-in OTel telemetry flows to honeycomb with zero custom instrumentation. setting `OTEL_RESOURCE_ATTRIBUTES="sprite.name=<name>,waggle.role=worker"` produces filterable columns in honeycomb. confirmed columns available:

| column | type | notes |
|--------|------|-------|
| `sprite.name` | string | custom resource attribute, filterable — this is the agent identity |
| `waggle.role` | string | custom resource attribute, filterable |
| `session.id` | string | groups all events from one agent run |
| `event.name` | string | `user_prompt`, `api_request`, `tool_result`, `api_error` |
| `event.sequence` | integer | ordered timeline within a session |
| `tool_name` | string | `Bash`, `Read`, `Write`, `Edit`, `Glob`, `Grep`, etc. |
| `tool_parameters` | string | full parameters as JSON (bash commands, file paths, etc.) |
| `tool_result_size_bytes` | string | size of tool output |
| `success` | string | tool success/failure |
| `duration_ms` | string | per-event duration |
| `model` | string | which claude model was used (`claude-sonnet-4-5-20250929`, `claude-haiku-4-5-20251001`) |
| `input_tokens` | string | tokens sent to model |
| `output_tokens` | string | tokens received from model |
| `cache_creation_tokens` | string | prompt cache creation |
| `cache_read_tokens` | string | prompt cache hits |
| `cost_usd` | string | per-request cost |
| `terminal.type` | string | `non-interactive` for `-p` invocations |

this means tier 2 (deep inspection via honeycomb) works out of the box. no custom instrumentation needed for per-agent timelines, cost tracking, tool breakdowns, or error detection. filter by `sprite.name` + `session.id` and order by `event.sequence`.

note: sprites come pre-installed with claude code 2.1.39, node.js 22, git 2.48, and common tools. the default `~/.claude/settings.json` on sprites has `bypassPermissions` mode already enabled, so `--dangerously-skip-permissions` may not be needed.

**claude code hooks (PostToolUse)**: hooks fire reliably and receive a rich JSON payload via stdin containing `tool_name`, `tool_input` (full parameters), `tool_response` (full output), `session_id`, `cwd`, and `tool_use_id`. a simple shell script hook with a 5s timeout works. this confirms that tier-1 state markers can be implemented by installing a PostToolUse hook on each sprite that POSTs to the webapp.

example hook payload:
```json
{
  "session_id": "1b9e5881-...",
  "hook_event_name": "PostToolUse",
  "tool_name": "Bash",
  "tool_input": {"command": "ls -la /home/sprite/", "description": "List files"},
  "tool_response": {"stdout": "...", "stderr": "", "interrupted": false},
  "tool_use_id": "toolu_01Ejq...",
  "cwd": "/home/sprite",
  "permission_mode": "bypassPermissions"
}
```

**git concurrent writers**: two agents pushing to the same repo concurrently works with a simple retry pattern. when two agents edit different files and push simultaneously, the second push fails with `remote rejected` (expected). running `git pull --rebase` then retrying the push resolves cleanly — even for concurrent edits to the *same file* (as long as they touch different regions). git-as-shared-state is viable for the coordination mechanism, with the caveat that agents need a push-retry loop:

```
git add -A && git commit -m "..."
while ! git push origin main 2>/dev/null; do
  git pull --rebase origin main
done
```

true merge conflicts (same lines in same file) will still require manual resolution or orchestrator intervention, but this should be rare if the orchestrator assigns non-overlapping tasks.

**end-to-end integration**: ran a full integration test with an agent on one sprite sending state markers (via PostToolUse hook) to a webapp running on a different sprite, while simultaneously sending OTel telemetry to honeycomb. both tiers worked simultaneously. the agent's tool calls appeared in the webapp state API in near-real-time, and all 9 events (1 user_prompt, 4 api_requests, 4 tool_results) landed in honeycomb with correct `sprite.name=monitor-agent` attribution.

**webapp hosting via sprite url**: sprites expose HTTP services to the internet via `sprite url`. the URL routes to **port 8080** on the sprite (not configurable, must listen on 8080). set `sprite url update --auth public` for public access. a node.js Express server started via `setsid node server.js &` persists across `sprite exec` sessions. tested full external REST API access (POST state markers from outside, GET state, POST monitor messages). the URL format is `https://<sprite-name>-<hash>.sprites.app`.

**honeycomb query data API**: query results are available via a signed URL (returned in MCP query responses as `query_result_json`). the response format is chart-library-ready:
- `header`: column definitions with name, alias, and type
- `results`: aggregate rows (e.g., `{"COUNT": 9, "SUM(cost_usd)": 0.08, "sprite.name": "monitor-agent"}`)
- `series`: time-bucketed data points with ISO timestamps (e.g., `{"time": "2026-02-13T15:55:00Z", "data": {...}}`)
- `template`: the original query spec (breakdowns, calculations, granularity)

this means the webapp can fetch query results and render them directly into charts without transformation. the monitor agent runs a query via MCP, gets a `query_result_json` URL, and passes it to the webapp which fetches and renders it.

## constraints

- **language**: nodejs/typescript for all services (webapp, any backend, scripts, tooling)
- **agents**: all agents are claude code instances, running on [sprites](https://docs.sprites.dev) (firecracker microvms on fly.io)
- **data sources**: agent telemetry (via opentelemetry), github issues + PRs
- **observability backend**: honeycomb
- **agent evidence**: agents use [showboat + rodney](https://simonwillison.net/2026/Feb/10/showboat-and-rodney/) to produce human-verifiable evidence of their work

## system architecture

waggle has four main components:

```
┌─────────────────────────────────────────────────────┐
│                    sprites cluster                    │
│                                                       │
│  ┌──────────────┐   ┌──────────┐   ┌──────────┐     │
│  │ orchestrator  │──▶│ worker-1 │   │ worker-N │     │
│  │   sprite      │──▶│  sprite  │...│  sprite  │     │
│  └──────────────┘   └──────────┘   └──────────┘     │
│         │                │               │            │
│         │           OTel telemetry + state markers    │
│         ▼                ▼               ▼            │
│  ┌──────────────┐                                    │
│  │   monitor     │─── MCP tools ──▶ honeycomb        │
│  │   sprite      │                                    │
│  └──────┬───────┘                                    │
│         │ tool calls to update                       │
│         ▼                                             │
│  ┌──────────────┐                                    │
│  │  webapp       │◀── query data API ──── honeycomb  │
│  │  (separate    │                                    │
│  │   sprite or   │◀── state markers ──── agents      │
│  │   external)   │                                    │
│  └──────────────┘                                    │
└─────────────────────────────────────────────────────┘
```

### 1. orchestrator

a long-running claude code instance on a dedicated sprite. its job:

- break work into tasks and assign them to worker agents
- spawn worker sprites via `sprite exec -s <name> <command>` (which blocks until the agent completes)
- maintain a registry of active agents and their current assignments
- track completion and handle failures/retries

the orchestrator uses `sprite exec` as a natural sentinel: when the command returns, the agent is done. it can run multiple `sprite exec` calls concurrently (via background processes or task tool) to manage parallel workers.

### 2. worker agents

ephemeral claude code instances, each running in its own sprite. a worker:

- receives a task description (passed as a prompt to claude code)
- works autonomously until the task is complete
- uses showboat/rodney to document its work with screenshots and command output
- emits telemetry to honeycomb via OTel env vars
- emits lightweight state markers (see [telemetry pipeline](#telemetry-pipeline))

workers don't know about each other. they interact with the codebase (git), github (PRs/issues), and their own sprite filesystem. coordination between workers is mediated by the orchestrator.

### 3. monitor agent

a long-running claude code instance on its own sprite with honeycomb MCP tools. the monitor:

- has access to honeycomb MCP tools (run_query, run_bubbleup, list_slos, get_slo, create_board, etc.)
- runs investigative queries against agent telemetry in honeycomb
- pushes visualization updates to the webapp via tool calls (custom MCP tools or a REST API the webapp exposes)
- can create honeycomb boards for persistent dashboards
- acts as an autonomous analyst: detects anomalies, summarizes agent activity, flags issues

the monitor and webapp are separate processes but tightly coupled. the monitor has tools that let it update webapp state (e.g., "add a chart showing P95 latency for worker-3 over the last hour", "update the summary text for the investigation panel"). the webapp has components that know how to render honeycomb query results into visualizations using honeycomb's query data API.

### 4. visualization webapp

a typescript web application that provides the human-facing view of the agent swarm. see [visualization webapp](#visualization-webapp) for component details.

## agent model

### identity

each agent's identity is its sprite name (e.g., `orchestrator`, `worker-1`, `worker-review-pr-42`). this name is set as an OTel resource attribute and used to:

- filter telemetry in honeycomb (`resource.sprite.name = worker-1`)
- attribute git commits (git author set to sprite name)
- correlate PR/issue activity
- index state markers

the orchestrator is responsible for choosing meaningful sprite names when spawning workers.

### lifecycle

agents are not typed. any agent can do any work. instead, agents have observable **states** derived from what they're currently doing:

| state | meaning | how observed |
|-------|---------|-------------|
| spinning up | sprite is being created, claude code initializing | sprite exec started, no OTel events yet |
| working | actively making tool calls, writing code, running commands | tool_result events flowing in OTel |
| investigating | reading code, exploring, running queries but not writing | tool_result events, but only read-type tools |
| reviewing | interacting with github PRs (reading diffs, posting comments) | github-related tool calls in OTel |
| idle | claude code is thinking / waiting for API response | gap between tool_result events |
| blocked | waiting on external dependency or erroring | api_error events, long idle periods |
| terminating | task complete, sprite shutting down | session end event |

these states are **inferred** for the deep-inspection view (by querying honeycomb for the agent's recent tool_result events and classifying them). for the live overview, agents emit lightweight state markers (see below).

### agent invocation

each agent is invoked via `sprite exec`, which blocks until the command finishes and captures stdout/stderr. the orchestrator sets env vars inline:

```bash
sprite exec -s <sprite-name> -- bash -c '
export ANTHROPIC_API_KEY="..."
export CLAUDE_CODE_ENABLE_TELEMETRY=1
export OTEL_METRICS_EXPORTER=otlp
export OTEL_LOGS_EXPORTER=otlp
export OTEL_EXPORTER_OTLP_PROTOCOL=http/protobuf
export OTEL_EXPORTER_OTLP_ENDPOINT=https://api.honeycomb.io:443
export OTEL_EXPORTER_OTLP_HEADERS="x-honeycomb-team=..."
export OTEL_RESOURCE_ATTRIBUTES="sprite.name=<sprite-name>,waggle.role=worker"

claude -p "
you are a waggle worker agent. your identity is <sprite-name>.
your task: <task description>

repo: <github repo url>
branch: <working branch>

conventions:
- use showboat to document your work
- commit frequently with clear messages
- your git author is: <sprite-name>@waggle.dev
" --output-format text
'
```

note: sprites ship with `bypassPermissions` in `~/.claude/settings.json` by default, so `--dangerously-skip-permissions` is not needed. the `--output-format text` flag makes stdout capture cleaner for the orchestrator to parse.

## orchestration

### single orchestrator (MVP)

one orchestrator manages all workers directly. it:

- reads from a task source (github issues, a task file, or its own planning)
- decomposes large tasks into worker-sized units
- spawns workers via `sprite exec`, one per task
- monitors completion (sprite exec blocks until done)
- handles dependencies between tasks (doesn't spawn task B until task A completes)

this is simple, observable, and sufficient for small-to-medium swarms (< ~10 concurrent workers).

```
orchestrator
├── worker-1 (implement auth endpoint)
├── worker-2 (write auth tests)
├── worker-3 (update API docs)
└── worker-4 (review PR #42)
```

### hierarchical orchestrators (future)

for larger swarms, the orchestrator can spawn sub-orchestrators that manage domains:

```
orchestrator
├── sub-orch-frontend
│   ├── worker-fe-1
│   └── worker-fe-2
├── sub-orch-backend
│   ├── worker-be-1
│   └── worker-be-2
└── sub-orch-testing
    ├── worker-test-1
    └── worker-test-2
```

sub-orchestrators are just workers whose task is "manage these sub-tasks". they use the same sprite exec pattern recursively.

**tradeoffs:**
- more parallelism and domain specialization
- harder to observe (deeper nesting = more indirection)
- coordination between sub-orchestrators becomes a problem (e.g., frontend needs backend API changes)
- the visualization needs to represent hierarchy

the recommended path: start with single orchestrator. add hierarchy only when the single orchestrator becomes a bottleneck (too many concurrent tasks, too much context in one agent).

## agent coordination

agents need to share state: code changes, task status, intermediate results. the exact mechanism is a design decision to resolve during prototyping, but experimentation has narrowed the options.

**most viable: git as shared state** (tested). agents commit/pull from a shared repo. concurrent pushes to different files resolve cleanly with `git pull --rebase`. even concurrent edits to the same file work if they touch different regions. agents need a push-retry loop. risk: true merge conflicts (same lines) require orchestrator intervention, but the orchestrator can minimize this by assigning non-overlapping tasks.

**other candidates** (not yet tested):
- **blob storage via s3fs**: install FUSE + s3fs on sprites to mount shared S3 bucket as local filesystem. matches the original "markdown files on shared storage" vision. risk: FUSE isn't native to sprites, adds setup complexity.
- **sprite persistent storage + transfers**: use sprite CLI to copy files between sprites. risk: manual, doesn't scale well.
- **orchestrator as message broker**: workers report results to orchestrator (via stdout captured by sprite exec). orchestrator relays information to dependent workers via their prompts.

the only firm decision: the orchestrator knows a worker is done because `sprite exec` blocks until completion and captures stdout/stderr. this is the primary coordination primitive.

## telemetry pipeline

waggle uses a two-tier observability model:

### tier 1: lightweight state markers (live view)

for the real-time "what are agents doing right now?" view, agents emit simple state markers. these are cheap to produce and cheap to read, avoiding constant honeycomb queries for the live dashboard.

options for implementation:
- **OTel log events with a custom event type** (e.g., `waggle.agent.state_change`) emitted via claude code hooks
- **a simple REST endpoint** on the webapp that agents POST status updates to
- **a shared state file** per agent (e.g., `/shared/state/<sprite-name>.json`) polled by the webapp

the state marker contains:
```json
{
  "agent_id": "worker-1",
  "state": "working",
  "task": "implement auth endpoint",
  "started_at": "2026-02-13T10:00:00Z",
  "last_heartbeat": "2026-02-13T10:05:32Z"
}
```

the webapp polls or receives these markers and updates the live 2d view accordingly. this is the "cheap" path — no honeycomb queries needed.

### tier 2: deep inspection via honeycomb (on-demand)

when a user clicks on an agent in the visualization, the webapp queries honeycomb for that agent's detailed telemetry:

- **timeline**: sequence of tool_result events, filterable by agent_id
- **token usage**: claude_code.token.usage broken down by input/output/cache
- **cost**: claude_code.cost.usage over the agent's lifetime
- **tool breakdown**: which tools the agent used, how often, success/failure rates
- **errors**: api_error events, tool failures

these queries use honeycomb's query data API, filtered by the agent's sprite name in the OTel resource attributes. the response data is rendered into interactive visualizations in the webapp.

### telemetry configuration (validated)

each sprite is configured with OTel env vars. the following configuration has been tested and confirmed working:

```bash
export ANTHROPIC_API_KEY="$ANTHROPIC_API_KEY"
export CLAUDE_CODE_ENABLE_TELEMETRY=1
export OTEL_METRICS_EXPORTER=otlp
export OTEL_LOGS_EXPORTER=otlp
export OTEL_EXPORTER_OTLP_PROTOCOL=http/protobuf
export OTEL_EXPORTER_OTLP_ENDPOINT=https://api.honeycomb.io:443
export OTEL_EXPORTER_OTLP_HEADERS="x-honeycomb-team=$HONEYCOMB_API_KEY"
export OTEL_RESOURCE_ATTRIBUTES="sprite.name=$SPRITE_NAME,waggle.role=worker"
```

telemetry lands in a `claude-code` dataset in honeycomb automatically (created on first event). the `OTEL_EXPORTER_OTLP_PROTOCOL=http/protobuf` is required. these env vars are set by the orchestrator when spawning each sprite via `sprite exec`.

### claude code hook for state markers (validated)

a PostToolUse hook emits state markers on each tool call. the hook receives rich JSON via stdin (tool_name, tool_input, tool_response, session_id). a simple script extracts what we need and POSTs to the webapp.

hook script (`/opt/waggle/post_state.sh`):
```bash
#!/bin/bash
INPUT=$(cat)
TOOL_NAME=$(echo "$INPUT" | jq -r '.tool_name')
SESSION_ID=$(echo "$INPUT" | jq -r '.session_id')
curl -s -X POST "http://<webapp-host>/api/state" \
  -H 'Content-Type: application/json' \
  -d "{\"agent_id\":\"${SPRITE_NAME}\",\"session_id\":\"${SESSION_ID}\",\"state\":\"working\",\"tool\":\"${TOOL_NAME}\",\"timestamp\":\"$(date -u +%Y-%m-%dT%H:%M:%SZ)\"}"
```

hook configuration (in `~/.claude/settings.json` on each sprite):
```json
{
  "permissions": {
    "defaultMode": "bypassPermissions"
  },
  "hooks": {
    "PostToolUse": [
      {
        "matcher": "",
        "hooks": [
          {
            "type": "command",
            "command": "/opt/waggle/post_state.sh",
            "timeout": 5
          }
        ]
      }
    ]
  }
}
```

this gives the webapp near-real-time updates on agent activity without polling honeycomb. the 5s timeout ensures a hung POST doesn't block the agent.

## visualization webapp

### overview

the webapp renders the agent swarm as a 2d space with a honeycomb/hive aesthetic. agents are represented as bee actors that move and change appearance based on their state.

### components

**agent canvas** (main area)
- 2d space where agent actors (bees) are positioned
- each bee shows: agent name, current state (via animation/color), current task (label)
- bees animate based on state: buzzing when working, hovering when idle, arriving when spinning up, departing when terminating
- clicking a bee opens the deep inspection panel

**github activity feed** (left sidebar)
- scrolling feed of PR and issue activity
- shows: PR title, author (agent name), status (open/merged/reviewing), linked issue
- data source: github webhooks or polling the github API on a timer
- PRs and issues are attributed to agents via git author matching against sprite names

**stats panel** (bottom)
- aggregate metrics: total agents active, tasks completed, tokens consumed, cost
- data source: honeycomb queries (cached, refreshed periodically) or aggregated from state markers

**SLO panel** (bottom)
- if SLOs are defined in honeycomb, show their status
- data source: honeycomb MCP's list_slos / get_slo (via monitor agent pushing updates)

**deep inspection panel** (overlay/drawer, opened on agent click)
- timeline of agent activity (tool calls, commits, PR interactions) — queried from honeycomb by agent_id
- token/cost sparkline
- current task description and progress
- link to honeycomb trace view
- showboat output (the agent's self-documented evidence of work)

**monitor feed** (right sidebar or bottom)
- text feed of the monitor agent's observations and summaries
- the monitor agent pushes these via its webapp tools ("post a message to the monitor feed")
- could include: anomaly alerts, cost warnings, summary of swarm progress

### data flow

```
state markers (tier 1)  ──▶  webapp state store  ──▶  agent canvas (live)
                                                  ──▶  stats panel (aggregated)

user clicks agent       ──▶  webapp queries honeycomb  ──▶  deep inspection panel

github webhook/poll     ──▶  webapp                    ──▶  github activity feed

monitor agent           ──▶  webapp REST API           ──▶  SLO panel
                                                       ──▶  monitor feed
                                                       ──▶  custom charts
```

### MVP vs. aspirational

**MVP**: functional dashboard with agent list (not animated bees), state indicators, github feed, and on-click honeycomb query results. standard web UI, no canvas/animation.

**aspirational**: the full techno-hive visualization with animated bee sprites, honeycomb-cell layouts, particle effects, and the whimsical aesthetic from the concept art. this is a visual polish layer on top of the MVP architecture.

## monitor agent

the monitor agent is distinct from the webapp but communicates with it. it runs as a long-running claude code instance with:

**tools available:**
- honeycomb MCP tools (run_query, run_bubbleup, list_slos, get_slo, create_board, get_trace_link)
- custom webapp MCP tools or REST API calls for updating the visualization:
  - `update_chart(panel_id, honeycomb_query_id)` — tell the webapp to render a honeycomb query result
  - `post_message(feed, text)` — post a message to the monitor feed
  - `set_slo_status(slo_id, status)` — update SLO panel
  - `highlight_agent(agent_id, reason)` — visually highlight an agent in the canvas

**behavior:**
- periodically queries honeycomb for swarm-level metrics (total errors, cost trends, throughput)
- runs BubbleUp when anomalies are detected (e.g., one agent consuming far more tokens than others)
- summarizes swarm activity and posts to the monitor feed
- creates honeycomb boards for persistent investigation results
- responds to user queries via the webapp (stretch goal: a chat interface where users can ask the monitor questions)

the monitor agent's loop is something like:

```
while running:
  1. check swarm health (query honeycomb for error rates, cost, throughput)
  2. if anomaly detected:
     - run BubbleUp to identify differentiators
     - post findings to monitor feed
     - highlight affected agent(s) in webapp
  3. update SLO panel with current SLO status
  4. update stats with latest aggregate metrics
  5. sleep / wait for next check interval
```

**restart-with-recovery pattern** (validated): a single claude code session can sustain ~100 monitor cycles before context window exhaustion (~25-50 minutes at 30-60s intervals). the monitor should be wrapped in a supervisor loop:

```bash
#!/bin/bash
# monitor_supervisor.sh - runs on the monitor sprite
while true; do
  claude -p "$(cat /opt/waggle/monitor_prompt.txt)" --output-format text 2>&1 | tee -a /var/log/waggle-monitor.log
  echo "[supervisor] monitor exited at $(date -u), restarting in 5s..."
  sleep 5
done
```

the monitor prompt includes instructions to:
- read `/tmp/monitor_state.json` on startup (if it exists) to resume context
- write `/tmp/monitor_state.json` before exiting with current state
- exit gracefully after N cycles or when context usage exceeds 80%

honeycomb itself is durable state — the monitor can always re-derive swarm status from queries on restart, so lost in-memory state is recoverable.

## github integration

github PRs and issues are data sources for the visualization, not coordination mechanisms.

### data ingestion

- **webhook-based** (preferred): configure a github webhook on the target repo that sends PR and issue events to the webapp's API. low latency, event-driven.
- **polling fallback**: the webapp polls the github API for recent PR/issue activity on a timer. simpler to set up, higher latency.

### attribution

agents are attributed to github activity by matching:
- git commit author (set to `<sprite-name>@waggle.dev` by convention)
- PR/issue creator (if agents use `gh` CLI, they auth as a bot account — need to map bot account to agent)

this is an area where the sprite-name-as-identity convention pays off: if commit authors and OTel resource attributes both use the sprite name, correlation is straightforward.

## infrastructure

### sprites

- each agent runs in its own sprite (persistent firecracker microVM)
- sprites come pre-installed with claude code, node.js 22, git, and common tools
- orchestrator and monitor are long-running sprites; workers are ephemeral (created per task, destroyed after)
- sprites can expose HTTP services via `sprite url`, useful for the webapp
- checkpoints can snapshot sprite state for recovery

### deployment

- webapp runs on a sprite listening on port 8080, exposed via `sprite url` (e.g., `https://<name>-<hash>.sprites.app`). set `sprite url update --auth public` for public access. daemonize with `setsid node server.js &` to persist across `sprite exec` sessions
- all sprites are in the same fly.io region for low-latency communication
- honeycomb API key and github tokens are configured as environment variables on each sprite

### cost considerations

- sprites bill for actual compute (burst to 8 CPU / 16GB RAM, billed per use)
- storage: $0.50/GB-month hot, $0.02/GB-month cold, 100GB per sprite
- claude code API costs: tracked via OTel (`claude_code.cost.usage` metric)
- honeycomb costs: depend on event volume. each tool call generates an event; a busy swarm could generate significant volume

## open questions

1. **coordination mechanism**: git works for concurrent writers on non-overlapping files (validated). remaining question: at what scale do merge conflicts become a real problem? and how should the orchestrator handle true conflicts (same-line edits)? retry with rebase? abort and reassign? branch-per-agent?

2. **agent autonomy vs. orchestrator control**: should workers ever pick up work on their own (e.g., self-assigning github issues)? or should all work flow through the orchestrator? the MVP assumes orchestrator-only, but autonomous agents would be more interesting to watch.

3. **webapp hosting**: ~~should the webapp run on a sprite or externally?~~ validated: sprite hosting works. `sprite url` routes to port 8080, public access via `--auth public`. remaining question: how reliable is sprite URL for a long-running demo? does the URL persist across sprite restarts?

4. **monitor agent persistence**: tested: a single claude code session used ~12% of its 200k context window for 10 cycles of read/write/bash work (~2,400 tokens/cycle). for a monitor that queries honeycomb (heavier responses), estimate ~100 cycles before context exhaustion, or ~25-50 minutes at a 30-60s interval. the monitor needs a **restart-with-recovery pattern**: run N cycles → write state to file → exit → supervisor restarts → read state file → resume. the supervisor can be a simple bash loop or a systemd service on the sprite. honeycomb itself acts as durable state — the monitor can always re-derive swarm status from queries on restart.

5. **workload**: what do the agents actually work on? this is specced separately but directly affects how interesting the visualization is. self-referential (waggle builds waggle) is the most compelling demo.

6. **agent-to-webapp communication**: validated that REST API works (POST /api/state, POST /api/monitor, etc.). remaining decision: should the monitor agent use these REST endpoints directly (via curl in hooks/bash), or should we wrap them as a custom MCP server so the monitor can use tool calls? MCP is cleaner but more setup. for worker state markers, hooks + curl is confirmed working. for monitor agent, MCP tools would be more natural.

7. **scale**: how many concurrent agents before the system breaks down? sprites have resource limits, honeycomb has event volume costs, the single orchestrator has context window limits. what's the practical ceiling?

8. **security**: agents run with `--dangerously-skip-permissions`. what guardrails exist? sprite isolation (firecracker) is the primary sandbox, but agents with github tokens and honeycomb API keys could still cause damage.

9. **github identity**: if all agents auth to github via a single bot token, how do we distinguish which agent created which PR? git author is set per-agent, but github API calls (creating PRs, posting comments) all come from the same account. may need per-agent github apps or a proxy that tags requests.
