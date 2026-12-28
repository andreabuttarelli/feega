#!/bin/sh
set -e; H=$(cd "$(dirname "$0")" && pwd); D=$H/../build/web/dist
cp "$H/font.woff2" "$H/embeds.js" "$H/send.js" "$H/native-pages.js" "$H/transport.js" "$H/theme.js" "$H/persist.js" "$H/engine.js" "$H/stage-dots.js" "$H/webapp-nav.js" "$H/route-history.js" "$H/redirects.js" "$H/webpage.js" "$H/cloud-view.js" "$H/cloud-app.js" "$H/shell-host.js" "$H/share-view.js" "$H/studio-view.js" "$H/admin-view.js" "$H/crm-labels.js" "$H"/area-*.js "$D/"
node "$H/patch.mjs" "$D"
node "$H/bridge.mjs" "$D"
