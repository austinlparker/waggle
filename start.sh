#!/bin/bash
set -a
source /home/sprite/waggle/.env
set +a
cd /home/sprite/waggle/packages/webapp
exec node dist-server/index.js
