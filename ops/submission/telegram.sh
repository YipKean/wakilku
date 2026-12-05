#!/usr/bin/env bash
set -euo pipefail
umask 077
cd "$(dirname "$0")/../.."
state="$PWD/.local/submission"
case "${1:-}" in
  buyer|seller|check|seller-session) ;;
  *) echo "Usage: $0 check|buyer|seller|seller-session" >&2; exit 2 ;;
esac
if [[ ! -s "$state/service.key" ]]; then echo "Start the submission services first." >&2; exit 1; fi
export WAKILKU_PICKUP_SECRET="$(<"$state/service.key")"
export WAKILKU_ENQUIRY_SHOP_ID=00000000-0000-4000-8000-000000000001
export WAKILKU_SELLER_BOT_BUSINESS_ID="$WAKILKU_ENQUIRY_SHOP_ID"
export WAKILKU_ENQUIRY_DB="$state/enquiries.sqlite"
export WAKILKU_PICKUP_INBOX="$WAKILKU_ENQUIRY_DB"
export WAKILKU_PICKUP_ROUTE_DB="$state/buyer-routes.sqlite"
export WAKILKU_PICKUP_URL=http://127.0.0.1:18878/telegram/pickup
export WAKILKU_MCP_URL=http://127.0.0.1:18877/mcp
export OPENAI_API_KEY=
node --input-type=module -e '
  const res = await fetch(process.env.WAKILKU_PICKUP_URL + "/health", {
    method: "POST", redirect: "error", signal: AbortSignal.timeout(3000),
    headers: { "content-type": "application/json", authorization: "Bearer " + process.env.WAKILKU_PICKUP_SECRET },
    body: "{}"
  });
  const data = await res.json();
  if (!res.ok || data.status !== "ready" || data.business_id !== process.env.WAKILKU_ENQUIRY_SHOP_ID)
    throw Error("Local pickup receiver is unavailable");
  console.log("Verified the local Ah Bakes pickup receiver.");
'
if [[ "$1" == check ]]; then exit 0; fi
if [[ "$1" == buyer ]]; then
  : "${TELEGRAM_BUYER_BOT_TOKEN:?Set the dedicated buyer bot token}"
  exec node packages/buyer-agent/telegram/bot.mjs
fi
if [[ "$1" == seller ]]; then
  : "${TELEGRAM_SELLER_BOT_TOKEN:?Set the dedicated seller bot token}"
  : "${TELEGRAM_SELLER_ID:?Set the private seller user ID}"
fi
endpoint=$(docker compose -p wakilku_submission_20261205 -f apps/local-storefront/compose.yaml port storefront-db 5432)
session_dir=$(mktemp -d "$state/session.XXXXXX")
DATABASE_URL="postgres://postgres@${endpoint}/wakilku_storefront" \
  node packages/business/local-session.mjs seller "$session_dir/seller.curl"
if [[ "$1" == seller-session ]]; then exit 0; fi
export WAKILKU_SELLER_SESSION_FILE="$session_dir/seller.curl"
export WAKILKU_SELLER_SHOP_ID="$WAKILKU_ENQUIRY_SHOP_ID"
export WAKILKU_SELLER_PRODUCT_ID=00000000-0000-4000-8000-000000000002
export WAKILKU_SELLER_ORIGIN=http://127.0.0.1:18881
exec node apps/telegram/seller-bot.mjs --start
