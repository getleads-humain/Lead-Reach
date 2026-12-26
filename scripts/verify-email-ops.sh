#!/usr/bin/env bash
# Email Ops Console end-to-end verification (dev server on :3100)
set -u
cd /home/z/my-project

PORT=3100
LOG=/tmp/emailops-dev.log
rm -f "$LOG"

echo "[verify] starting dev server on :$PORT …"
nohup npx next dev -p $PORT -H 127.0.0.1 > "$LOG" 2>&1 &
DEV_PID=$!

cleanup() { kill "$DEV_PID" 2>/dev/null; pkill -f "next dev -p $PORT" 2>/dev/null; }
trap cleanup EXIT

# Wait for server readiness
for i in $(seq 1 120); do
  if curl -s -o /dev/null -m 3 "http://127.0.0.1:$PORT/email-ops/login" 2>/dev/null; then
    echo "[verify] login page reachable after ~${i}s"
    break
  fi
  sleep 1
done

COOKIE=/tmp/emailops-cookies.txt
rm -f "$COOKIE"

echo
echo "[1] GET  /email-ops without session  → expect redirect to /email-ops/login"
code=$(curl -s -o /dev/null -w '%{http_code}' -m 60 "http://127.0.0.1:$PORT/email-ops")
echo "    status: $code"

echo "[2] POST /api/email-ops/auth/login with WRONG creds → expect 401"
code=$(curl -s -o /dev/null -w '%{http_code}' -m 30 -X POST \
  -H 'Content-Type: application/json' \
  -d '{"username":"admin-leadreach","password":"wrong"}' \
  "http://127.0.0.1:$PORT/api/email-ops/auth/login")
echo "    status: $code"

echo "[3] POST /api/email-ops/auth/login with founder creds → expect 200 + cookie"
code=$(curl -s -c "$COOKIE" -o /tmp/login-body.json -w '%{http_code}' -m 30 -X POST \
  -H 'Content-Type: application/json' \
  -d '{"username":"admin-leadreach","password":"Khyati@2012"}' \
  "http://127.0.0.1:$PORT/api/email-ops/auth/login")
echo "    status: $code  body: $(cat /tmp/login-body.json)"

echo "[4] GET  /email-ops with session → expect 200 console page"
code=$(curl -s -b "$COOKIE" -o /tmp/console.html -w '%{http_code}' -m 120 \
  "http://127.0.0.1:$PORT/email-ops")
echo "    status: $code  bytes: $(wc -c < /tmp/console.html)"
grep -q "Email Operations" /tmp/console.html && echo "    ✓ contains 'Email Operations'" || echo "    ✗ missing brand text"

echo "[5] GET  /api/email-ops/mailboxes → expect 15 dedicated inboxes"
curl -s -b "$COOKIE" -m 60 "http://127.0.0.1:$PORT/api/email-ops/mailboxes" -o /tmp/mailboxes.json
python3 - << 'PY'
import json
d = json.load(open('/tmp/mailboxes.json'))
ms = d.get('mailboxes', [])
print(f"    mailboxes: {len(ms)}  unread_total: {d.get('totalUnread')}  provider: {d.get('provider')}")
print("    sample:", ", ".join(m['email'] for m in ms[:4]))
assert len(ms) == 15, "expected 15 mailboxes"
PY

echo "[6] GET  /api/email-ops/messages?slug=prometheus-ceo → cached threads"
curl -s -b "$COOKIE" -m 60 "http://127.0.0.1:$PORT/api/email-ops/messages?slug=prometheus-ceo" -o /tmp/messages.json
python3 - << 'PY'
import json
d = json.load(open('/tmp/messages.json'))
print(f"    messages: {d.get('count')}  unread: {d.get('unread')}")
for m in (d.get('messages') or [])[:3]:
    print(f"      - [{m['direction']}] {m['subject']}  ({m['fromAddress'] or 'agent'})")
PY

echo "[7] GET  /api/email-ops/overview → stats + activity ledger"
curl -s -b "$COOKIE" -m 60 "http://127.0.0.1:$PORT/api/email-ops/overview" -o /tmp/overview.json
python3 - << 'PY'
import json
d = json.load(open('/tmp/overview.json'))
s = d.get('stats', {})
print(f"    stats: {s}")
print(f"    activity entries: {len(d.get('activity', []))}")
for a in d.get('activity', [])[:4]:
    print(f"      - [{a['action']}] {a['summary'][:76]}")
PY

echo "[8] POST /api/email-ops/agent-cycle {slug: kronos-orchestrator} → dedupe proof (already ran today)"
curl -s -b "$COOKIE" -m 120 -X POST -H 'Content-Type: application/json' \
  -d '{"slug":"kronos-orchestrator"}' \
  "http://127.0.0.1:$PORT/api/email-ops/agent-cycle" | head -c 220; echo

echo "[9] API without session → expect 401 on /api/email-ops/mailboxes"
code=$(curl -s -o /dev/null -w '%{http_code}' -m 30 "http://127.0.0.1:$PORT/api/email-ops/mailboxes")
echo "    status: $code"

echo
echo "[verify] done."
