#!/bin/bash

# Waggle Worker State Reporter (PostToolUse Hook)
# Reads tool execution result from stdin and POSTs state to webapp

# Read JSON payload from stdin (hook payload)
PAYLOAD=$(cat)

# Extract tool name from the JSON payload
TOOL_NAME=$(echo "$PAYLOAD" | grep -o '"tool_name":"[^"]*' | sed 's/"tool_name":"//' | head -n 1)

# If jq is available, use it for more reliable parsing
if command -v jq &> /dev/null; then
  TOOL_NAME=$(echo "$PAYLOAD" | jq -r '.tool_name // empty' | head -n 1)
fi

# Classify state based on tool name (matches TypeScript classifyTool logic)
STATE="working"

case "$TOOL_NAME" in
  Read|Glob|WebFetch)
    STATE="reading"
    ;;
  Grep|WebSearch)
    STATE="searching"
    ;;
  Edit|Write|NotebookEdit)
    STATE="writing"
    ;;
  Bash)
    STATE="working"
    ;;
  Task)
    STATE="orchestrating"
    ;;
  Think|Plan)
    STATE="thinking"
    ;;
  *)
    STATE="working"
    ;;
esac

# Get environment variables
WEBAPP_URL="${WAGGLE_WEBAPP_URL:-http://localhost:8080}"
AGENT_ID="${WAGGLE_AGENT_ID:-unknown}"
AGENT_NAME="${WAGGLE_AGENT_NAME:-worker}"

# POST state to webapp (fire and forget, run in background)
TIMESTAMP=$(($(date +%s) * 1000))
curl -s -X POST "$WEBAPP_URL/api/state" \
  -H "Content-Type: application/json" \
  -d "{
    \"agent_id\": \"$AGENT_ID\",
    \"agent_name\": \"$AGENT_NAME\",
    \"state\": \"$STATE\",
    \"tool_name\": \"$TOOL_NAME\",
    \"timestamp\": $TIMESTAMP
  }" > /dev/null 2>&1 &

# Exit successfully (don't block the agent)
exit 0
