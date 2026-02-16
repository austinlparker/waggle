#!/bin/bash
set -e

# Waggle Monitor Starter
# Usage: start_monitor.sh <webapp-url>

if [ $# -lt 1 ]; then
  echo "Usage: start_monitor.sh <webapp-url>"
  exit 1
fi

WEBAPP_URL="$1"

echo "Starting Waggle Monitor..."
echo "Webapp URL: $WEBAPP_URL"

# Set environment variables
export WAGGLE_WEBAPP_URL="$WEBAPP_URL"
export OTEL_EXPORTER_OTLP_ENDPOINT="https://api.honeycomb.io:443"
export OTEL_EXPORTER_OTLP_HEADERS="x-honeycomb-team=BWosFU5HgGYf8lZpVcuQ2B"
export OTEL_SERVICE_NAME="waggle-monitor"

# POST initial state to webapp
TIMESTAMP=$(($(date +%s) * 1000))
curl -s -X POST "$WEBAPP_URL/api/state" \
  -H "Content-Type: application/json" \
  -d "{
    \"agent_id\": \"monitor\",
    \"agent_name\": \"monitor\",
    \"state\": \"monitoring\",
    \"timestamp\": $TIMESTAMP
  }" || echo "Warning: Failed to post state to webapp"

# Get script directory and run supervisor
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

echo "Starting monitor supervisor..."
exec bash "$SCRIPT_DIR/monitor_supervisor.sh"
