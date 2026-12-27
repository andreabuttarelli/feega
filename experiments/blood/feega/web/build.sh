#!/bin/sh
set -e; H=$(cd "$(dirname "$0")" && pwd); D=$H/../build/web/dist
cp "$H/font.woff2" "$D/"
node "$H/patch.mjs" "$D"
