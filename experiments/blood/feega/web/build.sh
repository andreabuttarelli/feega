#!/bin/sh
set -e; H=$(cd "$(dirname "$0")" && pwd); D=$H/../build/web/dist
cp "$H/font.woff2" "$H/embeds.js" "$H/send.js" "$H/transport.js" "$H/theme.js" "$H/persist.js" "$H/engine.js" "$H/webapp-nav.js" "$H/route-history.js" "$H/redirects.js" "$H/webpage.js" "$H"/area-*.js "$D/"
node "$H/patch.mjs" "$D"
node "$H/bridge.mjs" "$D"
