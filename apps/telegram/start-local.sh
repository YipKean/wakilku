#!/usr/bin/env bash
set -eu
cd "$(dirname "$0")"
case "${1:-}" in
  buyer)
    if [[ -z "${TELEGRAM_BUYER_BOT_TOKEN:-}" ]]; then
      IFS= read -rs -p 'Buyer bot token (hidden): ' TELEGRAM_BUYER_BOT_TOKEN
      printf '\n' >&2
    fi
    export TELEGRAM_BUYER_BOT_TOKEN
    ;;
  seller)
    if [[ -z "${TELEGRAM_SELLER_BOT_TOKEN:-}" ]]; then
      IFS= read -rs -p 'Seller bot token (hidden): ' TELEGRAM_SELLER_BOT_TOKEN
      printf '\n' >&2
    fi
    if [[ -z "${TELEGRAM_SELLER_ID:-}" ]]; then
      IFS= read -r -p 'Kean’s verified private Telegram user ID: ' TELEGRAM_SELLER_ID
    fi
    export TELEGRAM_SELLER_BOT_TOKEN TELEGRAM_SELLER_ID
    ;;
  receiver|check) ;;
  *) printf 'Usage: %s receiver|buyer|seller|check\n' "$0" >&2; exit 2 ;;
esac
exec node ah-bakes-local.mjs "$1"
