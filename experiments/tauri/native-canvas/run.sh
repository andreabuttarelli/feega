#!/bin/zsh
set -e
HERE=${0:a:h}
SITE=${1:?usage: run.sh <address of a running site>}
APP="${OUT:-$HOME/.cache/feega-tauri}/Feega Native Canvas.app"

mkdir -p "$APP/Contents/MacOS"
swiftc -O $HERE/main.swift -o "$APP/Contents/MacOS/native-canvas"
cat > "$APP/Contents/Info.plist" <<P
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
<key>CFBundleExecutable</key><string>native-canvas</string>
<key>CFBundleIdentifier</key><string>app.feega.experiment.native-canvas</string>
<key>CFBundleName</key><string>Feega Native Canvas</string>
<key>CFBundlePackageType</key><string>APPL</string>
<key>NSHighResolutionCapable</key><true/>
<key>NSAppTransportSecurity</key><dict><key>NSAllowsLocalNetworking</key><true/></dict>
</dict></plist>
P
codesign --force --sign - "$APP"
open -n -a "$APP" --env SITE=$SITE
