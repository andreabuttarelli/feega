#!/bin/sh
# Builds feega/build/web/dist. Needs Blood 0.0.23, Node 20+, and wasm-ld.
set -e
H=$(cd "$(dirname "$0")" && pwd); T=$(cd "$(mktemp -d)" && pwd -P); trap 'rm -rf "$T"' EXIT
cp -r "$H/../svelte-blood/." "$T/"
cp "$H/overlay/web_main.blood" "$H/overlay/package.blood" "$T/targets/web/"
cp "$H/overlay/text.blood" "$T/targets/web/uiweb/src/text.blood"
node "$T/src/stage.mjs" build "$H" web
SITE="$H/site" sh "$H/web/build.sh"
echo "Run: node $H/web/serve.mjs $H/build/web/dist"
