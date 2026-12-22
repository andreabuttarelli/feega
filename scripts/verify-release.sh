#!/usr/bin/env bash
set -uo pipefail

VERSION="$1"
PUBLISHER="andreabuttarelli"
EXTENSION="feega"
POLL_SECONDS=15
POLL_ROUNDS=12
NPX_PORT=4173
LANDING_URL="https://www.feega.app/download"
MAC_FEED="https://github.com/${GITHUB_REPOSITORY}/releases/download/desktop-latest/latest-mac.json"
MARKETPLACE_QUERY='{"filters":[{"criteria":[{"filterType":7,"value":"'"$PUBLISHER.$EXTENSION"'"}]}],"flags":914}'

summary() { echo "$1" >> "$GITHUB_STEP_SUMMARY"; }

poll() {
  local label="$1"
  shift
  for _ in $(seq 1 "$POLL_ROUNDS"); do
    if "$@" > /dev/null 2>&1; then
      summary "- live: $label"
      return 0
    fi
    sleep "$POLL_SECONDS"
  done
  summary "- NOT YET: $label"
  echo "::warning::$label not live after $((POLL_SECONDS * POLL_ROUNDS))s"
  return 1
}

npm_latest() { [ "$(npm view feega dist-tags.latest)" = "$VERSION" ]; }
open_vsx() { curl -fsS "https://open-vsx.org/api/$PUBLISHER/$EXTENSION/$VERSION" > /dev/null; }
marketplace() {
  curl -fsS -X POST "https://marketplace.visualstudio.com/_apis/public/gallery/extensionquery" \
    -H 'Content-Type: application/json' -H 'Accept: application/json;api-version=7.1-preview.1' \
    -d "$MARKETPLACE_QUERY" | grep -q "\"version\":\"$VERSION\""
}
mac_feed() { curl -fsSL "$MAC_FEED" | grep -q "$VERSION"; }
landing() { curl -fsSL "$LANDING_URL" | grep -q "$VERSION"; }

npx_answers() {
  local dir
  dir=$(mktemp -d)
  (cd "$dir" && exec npx -y "feega@$VERSION" --no-open --port "$NPX_PORT") > "$dir/log" 2>&1 &
  local pid=$!
  local status=1
  for _ in $(seq 1 30); do
    if [ "$(curl -s -o /dev/null -w '%{http_code}' "http://127.0.0.1:$NPX_PORT/")" = "200" ]; then
      status=0
      break
    fi
    sleep 2
  done
  kill "$pid" 2> /dev/null
  return "$status"
}

mode="${2:-check}"

if [ "$mode" = "wait-npm" ]; then
  poll "npm latest is $VERSION" npm_latest
  exit $?
fi

summary "### Release $VERSION: where it is live"
poll "npm latest is $VERSION" npm_latest
poll "Open VSX" open_vsx
poll "Visual Studio Marketplace" marketplace
poll "latest-mac.json" mac_feed
poll "feega.app/download shows $VERSION" landing
if npx_answers; then
  summary "- live: npx feega@$VERSION answers 200 in an empty folder"
else
  summary "- NOT OK: npx feega@$VERSION did not answer 200"
  echo "::warning::npx feega@$VERSION did not answer 200"
fi
exit 0
