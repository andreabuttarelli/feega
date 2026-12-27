#!/usr/bin/env bash
set -uo pipefail

VERSION="${1:-}"
PUBLISHER="andreabuttarelli"
EXTENSION="feega"
POLL_SECONDS=15
POLL_ROUNDS=60
BUDGET_SECONDS=1200
LANDING_URL="https://www.feega.app/download"
MAC_FEED="https://github.com/${GITHUB_REPOSITORY}/releases/download/desktop-latest/latest-mac.json"
TAURI_FEED="https://github.com/${GITHUB_REPOSITORY}/releases/download/desktop-latest/latest-tauri.json"
MARKETPLACE_QUERY='{"filters":[{"criteria":[{"filterType":7,"value":"'"$PUBLISHER.$EXTENSION"'"}]}],"flags":914}'

summary() { echo "$1" >> "$GITHUB_STEP_SUMMARY"; }

poll() {
  local label="$1"
  shift
  for _ in $(seq 1 "$POLL_ROUNDS"); do
    [ "$SECONDS" -lt "$BUDGET_SECONDS" ] || break
    if "$@" > /dev/null 2>&1; then
      summary "- live: $label"
      return 0
    fi
    sleep "$POLL_SECONDS"
  done
  summary "- NOT YET: $label"
  echo "::warning::$label not live yet"
  return 1
}

fetch() { curl -fsSL "$@" 2> /dev/null; }

has_version() {
  local body
  body=$(fetch "$@") || return 1
  [[ "$body" == *"$VERSION"* ]]
}

npm_latest() { [ "$(npm view feega dist-tags.latest)" = "$VERSION" ]; }
open_vsx() { fetch "https://open-vsx.org/api/$PUBLISHER/$EXTENSION/$VERSION" > /dev/null; }
marketplace() {
  local body
  body=$(fetch -X POST "https://marketplace.visualstudio.com/_apis/public/gallery/extensionquery" \
    -H 'Content-Type: application/json' -H 'Accept: application/json;api-version=7.1-preview.1' \
    -d "$MARKETPLACE_QUERY") || return 1
  [[ "$body" == *"\"version\":\"$VERSION\""* ]]
}
mac_feed() { has_version "$MAC_FEED"; }
tauri_feed() { has_version "$TAURI_FEED"; }
landing() { has_version "$LANDING_URL"; }

kill_tree() {
  local child
  for child in $(pgrep -P "$1" 2> /dev/null); do
    kill_tree "$child"
  done
  kill "$1" 2> /dev/null
}

npx_answers() {
  local dir log pid app app_port url status=1
  dir=$(mktemp -d)
  log="$dir/log"
  [ "$(cd "$dir" && npx -y "feega@$VERSION" --version 2> /dev/null | tail -1)" = "$VERSION" ] || return 1

  (cd "$dir" && exec python3 -u -m http.server 0 --bind 127.0.0.1) > "$dir/app.log" 2>&1 &
  app=$!
  for _ in $(seq 1 10); do
    app_port=$(sed -n 's/.*port \([0-9][0-9]*\).*/\1/p' "$dir/app.log" | head -1)
    [ -n "$app_port" ] && break
    sleep 1
  done
  [ -n "$app_port" ] || { kill_tree "$app"; return 1; }

  (cd "$dir" && exec npx -y "feega@$VERSION" --url "http://127.0.0.1:$app_port" --no-open) > "$log" 2>&1 &
  pid=$!
  for _ in $(seq 1 45); do
    kill -0 "$pid" 2> /dev/null || break
    url=$(sed -n 's/.*editor ready on \(http:\/\/[^ ]*\).*/\1/p' "$log" | head -1)
    if [ -n "$url" ]; then
      [ "$(curl -s -o /dev/null -w '%{http_code}' "$url")" = "200" ] && status=0
      break
    fi
    sleep 2
  done
  kill_tree "$pid"
  kill_tree "$app"
  wait "$pid" 2> /dev/null
  return "$status"
}

[ "${BASH_SOURCE[0]}" = "$0" ] || return 0

mode="${2:-check}"

if [ "$mode" = "wait-npm" ]; then
  poll "npm latest is $VERSION" npm_latest
  exit $?
fi

if [ "$mode" = "desktop-feed" ]; then
  summary "### Desktop $VERSION: where it is live"
  poll "latest-mac.json" mac_feed
  if [ "${MAC_SHELL:-electron}" = "tauri" ]; then
    poll "latest-tauri.json" tauri_feed
  fi
  exit 0
fi

summary "### Release $VERSION: where it is live"
poll "npm latest is $VERSION" npm_latest
poll "Open VSX" open_vsx
poll "Visual Studio Marketplace" marketplace
poll "feega.app/download shows $VERSION" landing
if npx_answers; then
  summary "- live: npx feega@$VERSION answers 200 in an empty folder"
else
  summary "- NOT OK: npx feega@$VERSION did not answer 200"
  echo "::warning::npx feega@$VERSION did not answer 200"
fi
exit 0
