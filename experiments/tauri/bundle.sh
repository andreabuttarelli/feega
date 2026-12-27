#!/bin/zsh
set -e
HERE=${0:a:h}
APP="${1:?folder for the app}/Feega Tauri Experiment.app"

(cd $HERE && cargo build --release)
mkdir -p "$APP/Contents/MacOS"
URL_TYPES=${FEEGA_SCHEME:+"<key>CFBundleURLTypes</key><array><dict><key>CFBundleURLName</key><string>Feega</string><key>CFBundleURLSchemes</key><array><string>$FEEGA_SCHEME</string></array></dict></array>"}
cp $HERE/target/release/feega-tauri-experiment "$APP/Contents/MacOS/"
cat > "$APP/Contents/Info.plist" <<P
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
<key>CFBundleExecutable</key><string>feega-tauri-experiment</string>
<key>CFBundleIdentifier</key><string>app.feega.experiment.tauri</string>
<key>CFBundleName</key><string>Feega Tauri Experiment</string>
<key>CFBundlePackageType</key><string>APPL</string>
<key>NSHighResolutionCapable</key><true/>
$URL_TYPES
<key>NSAppTransportSecurity</key><dict><key>NSAllowsLocalNetworking</key><true/></dict>
</dict></plist>
P
$HERE/host/build.sh "$APP/Contents/Resources/host"
codesign --force --sign - "$APP"
