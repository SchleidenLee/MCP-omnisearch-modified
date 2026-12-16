#!/usr/bin/env bash
# Usage: scripts/test-parallel.sh <API_KEY>
set -u
KEY="$1"
PROXY="$(grep -E '^HTTPS_PROXY=' .env | cut -d= -f2-)"
BASE="https://api.parallel.ai/v1"

call() {
  local label="$1" path="$2" body="$3"
  local start end
  start=$(date +%s%N)
  out=$(curl -sS --max-time 60 ${PROXY:+-x "$PROXY"} -w '\n%{http_code}' \
    -H "x-api-key: $KEY" -H 'content-type: application/json' \
    -d "$body" "$BASE$path")
  end=$(date +%s%N)
  echo "=== $label  HTTP $(echo "$out" | tail -n1)  $(( (end-start)/1000000 ))ms"
  echo "$out" | head -n -1 | head -c 900
  echo
}

call "search(fast)" /search '{"objective":"Find the GitHub repository for mcp-omnisearch","search_queries":["mcp-omnisearch github","mcp omnisearch MCP server"],"advanced_settings":{"max_results":3}}'
call "search(advanced)" /search '{"objective":"Compare 2026 pricing of web search APIs","search_queries":["web search API pricing 2026","search API price comparison"],"advanced_settings":{"max_results":3}}'
call "extract" /extract '{"urls":["https://github.com/spences10/mcp-omnisearch"]}'
call "images(fast)" /images/search '{"objective":"Photos of the Great Wall of China in autumn","search_queries":["Great Wall autumn","Great Wall of China photo"],"mode":"fast"}'
