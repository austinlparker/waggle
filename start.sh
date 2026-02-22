#!/bin/bash
cd /home/sprite/waggle/packages/webapp
# HONEYCOMB_API_KEY, GITHUB_TOKEN, GITHUB_REPO are set via sprite service env
exec node dist-server/index.js
