#!/bin/sh
set -e
H=$(cd "$(dirname "$0")" && pwd)
T=$(cd "$(mktemp -d)" && pwd -P)
trap 'rm -rf "$T"' EXIT
cp -r "$H/../svelte-blood/." "$T/"
cp "$H/../feega/overlay/web_main.blood" "$H/../feega/overlay/package.blood" "$T/targets/web/"
cp "$H/../feega/overlay/text.blood" "$T/targets/web/uiweb/src/text.blood"
node "$T/src/stage.mjs" build "$H" web
cp "$H/../feega/web/font.woff2" "$H/build/web/dist/"
node "$H/../feega/web/patch.mjs" "$H/build/web/dist"
echo "Run: node $H/../feega/web/serve.mjs $H/build/web/dist"
