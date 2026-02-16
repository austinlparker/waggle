#!/bin/bash
set -e

# Waggle Worker Hook Setup
# Usage: setup_hooks.sh <path-to-post_state.sh>

if [ $# -lt 1 ]; then
  echo "Usage: setup_hooks.sh <path-to-post_state.sh>"
  exit 1
fi

POST_STATE_SCRIPT="$1"

if [ ! -f "$POST_STATE_SCRIPT" ]; then
  echo "Error: post_state.sh not found at: $POST_STATE_SCRIPT"
  exit 1
fi

SETTINGS_FILE="$HOME/.claude/settings.json"

echo "Installing PostToolUse hook..."
echo "Hook script: $POST_STATE_SCRIPT"
echo "Settings file: $SETTINGS_FILE"

# Create ~/.claude if it doesn't exist
mkdir -p "$HOME/.claude"

# Hook config in Claude Code's array format
HOOK_JSON="{\"hooks\":{\"PostToolUse\":[{\"matcher\":\"\",\"hooks\":[{\"type\":\"command\",\"command\":\"bash $POST_STATE_SCRIPT\"}]}]}}"

# Create or update settings.json
if [ ! -f "$SETTINGS_FILE" ]; then
  echo "$HOOK_JSON" > "$SETTINGS_FILE"
  echo "Created new settings.json with PostToolUse hook"
else
  # Settings file exists - merge the hook
  if command -v jq &> /dev/null; then
    TMP_FILE=$(mktemp)
    jq ".hooks.PostToolUse = [{\"matcher\":\"\",\"hooks\":[{\"type\":\"command\",\"command\":\"bash $POST_STATE_SCRIPT\"}]}]" "$SETTINGS_FILE" > "$TMP_FILE"
    mv "$TMP_FILE" "$SETTINGS_FILE"
    echo "Updated existing settings.json with PostToolUse hook"
  else
    # Overwrite with hook config (no jq available)
    echo "$HOOK_JSON" > "$SETTINGS_FILE"
    echo "Wrote settings.json with PostToolUse hook (no jq, overwrote existing)"
  fi
fi

echo "Hook setup complete!"
