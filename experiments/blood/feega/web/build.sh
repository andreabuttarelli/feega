#!/bin/sh
set -e; H=$(cd "$(dirname "$0")" && pwd); D=$H/../build/web/dist
cp "$H/font.woff2" "$H/embeds.js" "$H/send.js" "$H/engine.js" "$H/stage-dots.js" "$H/webapp-nav.js" "$H/route-history.js" "$H/redirects.js" "$H/webpage.js" "$H/cloud-view.js" "$H/cloud-app.js" "$H"/area-*.js "$D/"
node "$H/patch.mjs" "$D"
node "$H/bridge.mjs" "$D"
