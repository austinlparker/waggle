#!/bin/bash
set -e

# Waggle Orchestrator Setup
# Usage: setup_orchestrator.sh <webapp-url>

if [ $# -lt 1 ]; then
  echo "Usage: setup_orchestrator.sh <webapp-url>"
  exit 1
fi

WEBAPP_URL="$1"

echo "Setting up Waggle orchestrator..."
echo "Webapp URL: $WEBAPP_URL"

# Get script directory and project root
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_ROOT="$(cd "$SCRIPT_DIR/../../.." && pwd)"

# Set environment variables for the current shell
export WAGGLE_WEBAPP_URL="$WEBAPP_URL"
export OTEL_EXPORTER_OTLP_ENDPOINT="https://api.honeycomb.io:443"
export OTEL_EXPORTER_OTLP_HEADERS="x-honeycomb-team=BWosFU5HgGYf8lZpVcuQ2B"
export OTEL_SERVICE_NAME="waggle-orchestrator"

# Copy AGENTS.md to ~/.claude/projects for this directory
CLAUDE_PROJECT_DIR="$HOME/.claude/projects/$(echo $PROJECT_ROOT | sed 's|/|-|g')"
mkdir -p "$CLAUDE_PROJECT_DIR"
cp "$PROJECT_ROOT/AGENTS.md" "$CLAUDE_PROJECT_DIR/AGENTS.md"

echo "Orchestrator setup complete!"
echo ""
echo "Environment variables set:"
echo "  WAGGLE_WEBAPP_URL=$WAGGLE_WEBAPP_URL"
echo "  OTEL_EXPORTER_OTLP_ENDPOINT=$OTEL_EXPORTER_OTLP_ENDPOINT"
echo "  OTEL_SERVICE_NAME=$OTEL_SERVICE_NAME"
echo ""
echo "AGENTS.md copied to: $CLAUDE_PROJECT_DIR/AGENTS.md"
echo ""
echo "To start orchestrating, run Claude Code in: $PROJECT_ROOT"
