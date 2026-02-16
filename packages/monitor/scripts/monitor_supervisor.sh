#!/bin/bash

# Waggle Monitor Supervisor
# Restarts the monitor agent when it exits (due to context exhaustion)

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_ROOT="$(cd "$SCRIPT_DIR/../../.." && pwd)"

SYSTEM_PROMPT="$PROJECT_ROOT/packages/monitor/prompts/monitor_system.md"

echo "Starting Waggle Monitor Supervisor"
echo "System prompt: $SYSTEM_PROMPT"
echo "Project root: $PROJECT_ROOT"

cd "$PROJECT_ROOT"

# Restart loop
while true; do
  echo ""
  echo "$(date): Starting monitor agent..."

  # Launch Claude Code with the monitor system prompt
  claude -p "Begin monitoring cycle." --system-prompt "$(cat "$SYSTEM_PROMPT")" || true

  EXIT_CODE=$?
  echo "$(date): Monitor agent exited with code $EXIT_CODE"

  # Brief sleep before restart
  echo "Restarting in 5 seconds..."
  sleep 5
done
