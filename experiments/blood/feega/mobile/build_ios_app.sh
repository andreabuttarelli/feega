#!/bin/sh
set -e
H=$(cd "$(dirname "$0")" && pwd)
B="$H/ios/build"
[ -f "$B/out/libfeega.a" ] || sh "$H/build_ios.sh"
UI=""
for d in "$HOME"/.cache/blood/v1/pkgs/*/; do
    if [ -f "$d/package.blood" ] && grep -q 'name: "ui"' "$d/package.blood"; then UI="$d"; break; fi
done
[ -n "$UI" ] || { echo "ui toolchain package not found" >&2; exit 1; }
V="$B/vendor/ui"
rm -rf "$V"; mkdir -p "$V/ios" "$V/mac"
cp "$UI"/*.h "$V/"
cp "$UI/ios/BloodViewController.h" "$UI/ios/BloodViewController.m" "$V/ios/"
cp "$UI/mac/"*.h "$UI/mac/"*.m "$UI/mac/"*.inc "$UI/mac/"*.metallib "$V/mac/"
SDK=$(xcrun --sdk iphonesimulator --show-sdk-path)
CC="xcrun --sdk iphonesimulator clang"
TARGET="-target arm64-apple-ios17.4-simulator -isysroot $SDK"
FLAGS="-fobjc-arc -std=c23 -O1 -I$B/out -I$V -I$V/ios -I$V/mac"
O="$B/obj"; rm -rf "$O"; mkdir -p "$O"
$CC $TARGET $FLAGS -c "$V/ios/BloodViewController.m" -o "$O/BloodViewController.o"
$CC $TARGET $FLAGS -c "$V/mac/metal_mac.m" -o "$O/metal_mac.o"
$CC $TARGET $FLAGS -I"$H/ios/app" -c "$H/ios/app/AppDelegate.m" -o "$O/AppDelegate.o"
$CC $TARGET $FLAGS -I"$H/ios/app" -c "$H/ios/app/main.m" -o "$O/main.o"
APP="$B/Feega.app"
rm -rf "$APP"; mkdir -p "$APP"
$CC $TARGET "$O"/*.o "$B/out/libfeega.a" -o "$APP/feega" \
    -framework UIKit -framework Metal -framework QuartzCore -framework CoreText \
    -framework CoreGraphics -framework ImageIO -framework UniformTypeIdentifiers \
    -framework CoreVideo -framework IOSurface -framework Foundation
cp "$H/ios/app/Info.plist" "$APP/Info.plist"
xcrun --sdk iphonesimulator codesign -s - --force "$APP" >/dev/null 2>&1 || true
echo "$APP"
