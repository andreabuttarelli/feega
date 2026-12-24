#!/bin/bash
set -e

here="$(cd "$(dirname "$0")" && pwd)"
root="$(cd "$here/.." && pwd)"
try="${FEEGA_TRY_DIR:-/tmp/feega-try}"

cd "$root"
[ -d node_modules ] || npm ci --ignore-scripts

cd "$here"
[ -d node_modules ] || npm ci

latest="$(git -C "$root" tag --list 'release-v*' --sort=-v:refname | head -1 | sed 's/^release-v//')"
FEEGA_BUILD_VERSION="$latest" node build.mjs

mkdir -p "$try/user" "$try/home"
settings="$try/user/editor-settings.json"
[ -f "$settings" ] || echo '{"feegaInspect.layout":"chat"}' > "$settings"

FEEGA_TELEMETRY=0 DO_NOT_TRACK=1 FEEGA_NO_UPDATE=1 FEEGA_HOME="$try/home" exec npx electron . --user-data-dir="$try/user"
