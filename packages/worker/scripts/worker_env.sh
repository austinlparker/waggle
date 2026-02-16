#!/bin/bash

# Waggle Worker Environment Setup
# Usage: source worker_env.sh

# OpenTelemetry Configuration
export OTEL_EXPORTER_OTLP_ENDPOINT="https://api.honeycomb.io:443"
export OTEL_EXPORTER_OTLP_HEADERS="x-honeycomb-team=BWosFU5HgGYf8lZpVcuQ2B"
export OTEL_SERVICE_NAME="waggle-worker"

# Resource attributes (agent identity)
export OTEL_RESOURCE_ATTRIBUTES="agent.id=${WAGGLE_AGENT_ID},agent.name=${WAGGLE_AGENT_NAME}"

echo "Worker environment configured:"
echo "  OTEL_SERVICE_NAME=$OTEL_SERVICE_NAME"
echo "  OTEL_EXPORTER_OTLP_ENDPOINT=$OTEL_EXPORTER_OTLP_ENDPOINT"
echo "  OTEL_RESOURCE_ATTRIBUTES=$OTEL_RESOURCE_ATTRIBUTES"
