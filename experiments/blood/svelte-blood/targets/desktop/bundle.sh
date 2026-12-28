#!/bin/sh
set -e
HERE=$(cd "$(dirname "$0")" && pwd)
BLOOD=$(cd "$HERE/../../.." && pwd)
ROOT=$(cd "$HERE/../../../../.." && pwd)
OUT=${1:?output folder}
BIN="$BLOOD/feega/build/desktop/app"
DIST="$BLOOD/feega/build/web/dist"
if [ ! -x "$BIN" ]; then
  echo "missing $BIN; run: node svelte-blood/src/stage.mjs build feega desktop" >&2
  exit 1
fi
if [ ! -f "$DIST/index.html" ]; then
  echo "missing $DIST/index.html; run: sh feega/build.sh" >&2
  exit 1
fi
APP="$OUT/Blood.app"
mkdir -p "$APP/Contents/MacOS" "$APP/Contents/Resources"
cp "$BIN" "$APP/Contents/MacOS/Blood"
chmod +x "$APP/Contents/MacOS/Blood"
rm -rf "$APP/Contents/Resources/web"
cp -R "$DIST" "$APP/Contents/Resources/web"
rm -f "$APP/Contents/Resources/web/surface.wasm"
cp "$BLOOD/feega/web/serve.mjs" "$APP/Contents/Resources/serve.mjs"
cp "$BLOOD/feega/web/redirects.js" "$BLOOD/feega/web/webapp-nav.js" "$APP/Contents/Resources/"
echo '{"type":"module"}' > "$APP/Contents/Resources/package.json"
if [ -d "$ROOT/npx/dist" ]; then
  rm -rf "$APP/Contents/Resources/npx"
  mkdir -p "$APP/Contents/Resources/npx"
  cp -R "$ROOT/npx/dist" "$APP/Contents/Resources/npx/dist"
else
  echo "warning: $ROOT/npx/dist not found; the bundle has no engine" >&2
fi
if [ -f "$ROOT/desktop/icons/icon.png" ]; then
  cp "$ROOT/desktop/icons/icon.png" "$APP/Contents/Resources/icon.png"
fi
cat > "$APP/Contents/Info.plist" <<PLIST
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
<key>CFBundleExecutable</key><string>Blood</string>
<key>CFBundleIdentifier</key><string>app.feega.blood.experiment</string>
<key>CFBundleName</key><string>Blood</string>
<key>CFBundleDisplayName</key><string>Blood</string>
<key>CFBundleIconFile</key><string>icon</string>
<key>CFBundleShortVersionString</key><string>0.3.0</string>
<key>CFBundleVersion</key><string>0.3.0</string>
<key>CFBundleURLTypes</key><array><dict><key>CFBundleURLName</key><string>app.feega.blood.experiment</string><key>CFBundleURLSchemes</key><array><string>feega-blood</string></array></dict></array>
<key>CFBundlePackageType</key><string>APPL</string>
<key>CFBundleInfoDictionaryVersion</key><string>6.0</string>
<key>NSHighResolutionCapable</key><true/>
<key>NSPrincipalClass</key><string>NSApplication</string>
<key>NSAppTransportSecurity</key><dict>
<key>NSAllowsArbitraryLoads</key><true/>
<key>NSAllowsLocalNetworking</key><true/>
<key>NSAllowsArbitraryLoadsInWebContent</key><true/>
</dict>
</dict></plist>
PLIST
if command -v codesign >/dev/null 2>&1; then
  codesign --force --sign - "$APP" >/dev/null 2>&1 || true
fi
echo "$APP"
