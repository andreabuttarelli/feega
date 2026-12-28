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
APP="$OUT/Blood.AppDir"
mkdir -p "$APP/usr/bin" "$APP/usr/share/applications" "$APP/usr/share/icons/hicolor/256x256/apps"
cp "$BIN" "$APP/usr/bin/Blood"
chmod +x "$APP/usr/bin/Blood"
rm -rf "$APP/web"
cp -R "$DIST" "$APP/web"
cp "$BLOOD/feega/web/serve.mjs" "$APP/serve.mjs"
cp "$BLOOD/feega/web/redirects.js" "$BLOOD/feega/web/webapp-nav.js" "$APP/"
if [ -d "$ROOT/npx/dist" ]; then
  rm -rf "$APP/npx"
  mkdir -p "$APP/npx"
  cp -R "$ROOT/npx/dist" "$APP/npx/dist"
else
  echo "warning: $ROOT/npx/dist not found; the bundle has no engine" >&2
fi
if [ -f "$ROOT/desktop/icons/icon.png" ]; then
  cp "$ROOT/desktop/icons/icon.png" "$APP/icon.png"
  cp "$ROOT/desktop/icons/icon.png" "$APP/usr/share/icons/hicolor/256x256/apps/app.feega.blood.experiment.png"
fi
cat > "$APP/AppRun" <<'RUN'
#!/bin/sh
HERE=$(cd "$(dirname "$0")" && pwd)
exec "$HERE/usr/bin/Blood" "$@"
RUN
chmod +x "$APP/AppRun"
cat > "$APP/blood.desktop" <<'DESK'
[Desktop Entry]
Type=Application
Name=Blood
Comment=Feega interface experiment in Blood
Exec=Blood %u
Icon=app.feega.blood.experiment
Terminal=false
Categories=Development;
DESK
cp "$APP/blood.desktop" "$APP/usr/share/applications/blood.desktop"
echo "$APP"
