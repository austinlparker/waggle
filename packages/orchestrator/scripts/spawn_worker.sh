#!/bin/bash
set -e

# Waggle Worker Spawner
# Usage: spawn_worker.sh <sprite-name> <worker-name> <task-description> <repo-url> <branch>

if [ $# -lt 5 ]; then
  echo "Usage: spawn_worker.sh <sprite-name> <worker-name> <task-description> <repo-url> <branch>"
  exit 1
fi

SPRITE_NAME="$1"
WORKER_NAME="$2"
TASK_DESCRIPTION="$3"
REPO_URL="$4"
BRANCH="$5"

# Generate unique agent ID
AGENT_ID=$(uuidgen | tr '[:upper:]' '[:lower:]')

# Get webapp URL from environment
WEBAPP_URL="${WAGGLE_WEBAPP_URL:-http://localhost:8080}"

# Get script directory
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_ROOT="$(cd "$SCRIPT_DIR/../../.." && pwd)"

echo "Spawning worker: $WORKER_NAME on sprite: $SPRITE_NAME"
echo "Agent ID: $AGENT_ID"
echo "Branch: $BRANCH"

# POST spinning_up state to webapp
TIMESTAMP=$(($(date +%s) * 1000))
curl -s -X POST "$WEBAPP_URL/api/state" \
  -H "Content-Type: application/json" \
  -d "{
    \"agent_id\": \"$AGENT_ID\",
    \"agent_name\": \"$WORKER_NAME\",
    \"state\": \"spinning_up\",
    \"timestamp\": $TIMESTAMP
  }" || echo "Warning: Failed to post state to webapp"

# Sprite command (configurable via env)
SPRITE_CMD="${SPRITE_CMD:-sprite}"

# Create sprite if it doesn't exist
if ! $SPRITE_CMD list | grep -q "^$SPRITE_NAME "; then
  echo "Creating sprite: $SPRITE_NAME"
  $SPRITE_CMD create "$SPRITE_NAME"
fi

# Create task prompt by combining preamble and task
TASK_PROMPT=$(cat "$PROJECT_ROOT/packages/orchestrator/prompts/worker_preamble.md")
TASK_PROMPT="$TASK_PROMPT

$TASK_DESCRIPTION"

# Base64-encode the task prompt for safe transfer
TASK_PROMPT_B64=$(echo "$TASK_PROMPT" | base64)

# Read Claude credentials from orchestrator to share with worker
CREDS_B64=""
if [ -f "$HOME/.claude/.credentials.json" ]; then
  CREDS_B64=$(base64 < "$HOME/.claude/.credentials.json")
fi

# Execute on sprite: setup environment and launch Claude Code
$SPRITE_CMD exec -s "$SPRITE_NAME" -- bash -c "
  set -e

  # Skip Claude Code onboarding prompt and copy auth credentials
  mkdir -p ~/.claude
  echo '{\"hasCompletedOnboarding\": true, \"bypassPermissionsModeAccepted\": true}' > ~/.claude.json
  if [ -n \"$CREDS_B64\" ]; then
    echo \"$CREDS_B64\" | base64 -d > ~/.claude/.credentials.json
    chmod 600 ~/.claude/.credentials.json
  fi

  # Clone repo if not present
  if [ ! -d waggle ]; then
    git clone \"$REPO_URL\" waggle
  fi

  cd waggle

  # Checkout the assigned branch
  git fetch origin
  git checkout -B \"$BRANCH\" \"origin/$BRANCH\" || git checkout -b \"$BRANCH\"

  # Set environment variables
  export WAGGLE_WEBAPP_URL=\"$WEBAPP_URL\"
  export WAGGLE_AGENT_ID=\"$AGENT_ID\"
  export WAGGLE_AGENT_NAME=\"$WORKER_NAME\"
  export WAGGLE_BRANCH=\"$BRANCH\"

  # Source worker environment (sets OTel variables)
  source packages/worker/scripts/worker_env.sh

  # Setup PostToolUse hooks
  bash packages/worker/scripts/setup_hooks.sh \"\$(pwd)/packages/worker/scripts/post_state.sh\"

  # Decode task prompt and launch Claude Code
  DECODED_PROMPT=\$(echo \"$TASK_PROMPT_B64\" | base64 -d)
  claude -p \"\$DECODED_PROMPT\"
"

echo "Worker $WORKER_NAME spawned on sprite $SPRITE_NAME"
