#!/bin/sh
set -e; H=$(cd "$(dirname "$0")" && pwd); D=$H/../build/web/dist
cp "$H/font.woff2" "$H/embeds.js" "$H/page.html" "$D/"
node "$H/patch.mjs" "$D"
