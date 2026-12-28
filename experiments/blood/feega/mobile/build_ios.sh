#!/bin/sh
set -e
H=$(cd "$(dirname "$0")" && pwd); R=$(cd "$H/../.." && pwd)
B="$H/ios/build"; P="$B/app"
rm -rf "$B"; mkdir -p "$P/src/kit"
cp "$R"/svelte-blood/kit/ui/*.blood "$P/src/kit/"
for f in "$R"/feega/src/mobile*.blood; do cp "$f" "$P/src/"; done
cp "$R/feega/src/icons.blood" "$R/feega/src/brand.blood" "$P/src/"
cp "$H/ios/mobile_ios.blood" "$P/src/"
cat > "$P/package.blood" <<'PKG'
Package {
    name: "feega-mobile"
    entry: "app.mobile.blood_ios_open"
    deps: [
        Dep { name: "ui", source: .Blood, allow_ffi: true, allow_callbacks: ["blood_ui_live_relayout_cb"] },
    ]
    ffi: Ffi { symbols: ["blood_ios_*", "blood_ui_*", "blood_mac_*", "blood_linux_*", "feega_ios_*"] }
}
PKG
cd "$P"
[ -f package.lock ] || blood pkg lock --offline
mkdir -p "$B/out"
blood build app.mobile.blood_ios_open --target ios-sim-arm64 --emit staticlib --emit-header "$B/out/BloodApp.h" -o "$B/out/libfeega.a"
