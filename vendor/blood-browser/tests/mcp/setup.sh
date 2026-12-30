#!/bin/bash
# Keep clients and their dependencies out of the browser and the checkout.
set -eu
cd "$(dirname "$0")"
timeout 200 npm install --prefix . --no-save --ignore-scripts --no-audit --no-fund --package-lock=false \
  @modelcontextprotocol/sdk@1.32.3 @modelcontextprotocol/client@2.6.0 @modelcontextprotocol/inspector@2.20.0 zod@4 ajv@8
env=../../out/mcp-python
python3 -m venv "$env"
timeout 200 "$env/bin/python" -m pip install --disable-pip-version-check 'mcp==2.4.1' 'jsonschema==4.25.1'
