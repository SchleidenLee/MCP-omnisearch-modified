#!/usr/bin/env bash
# Usage: scripts/test-brave.sh <API_KEY>
set -u
KEY="$1"
PROXY="$(grep -E '^HTTPS_PROXY=' .env | cut -d= -f2-)"
BASE="https://api.search.brave.com/res/v1"

call() {
  local label="$1" path="$2"
  local start end out
  start=$(date +%s%N)
  out=$(curl -sS --max-time 60 ${PROXY:+-x "$PROXY"} -w '\n%{http_code}' \
    -H "X-Subscription-Token: $KEY" -H 'Accept: application/json' \
    "$BASE$path")
  end=$(date +%s%N)
  echo "=== $label  HTTP $(echo "$out" | tail -n1)  $(( (end-start)/1000000 ))ms"
  echo "$out" | head -n -1 | head -c 900
  echo
}

call "web" "/web/search?q=mcp-omnisearch+github&count=3"
call "web(zh)" "/web/search?q=%E9%9B%85%E6%80%9D%E9%98%85%E8%AF%BB+%E6%8A%80%E5%B7%A7&count=3"
call "web(site:)" "/web/search?q=site%3Agithub.com+searxng&count=3"
