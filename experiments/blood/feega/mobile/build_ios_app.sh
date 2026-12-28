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
$CC $TARGET $FLAGS -I"$H/ios/app" -c "$H/ios/app/FeegaBridge.m" -o "$O/FeegaBridge.o"
$CC $TARGET $FLAGS -I"$H/ios/app" -c "$H/ios/app/main.m" -o "$O/main.o"
APP="$B/Feega.app"
rm -rf "$APP"; mkdir -p "$APP"
$CC $TARGET "$O"/*.o "$B/out/libfeega.a" -o "$APP/feega" \
    -framework UIKit -framework Metal -framework QuartzCore -framework CoreText \
    -framework CoreGraphics -framework ImageIO -framework UniformTypeIdentifiers \
    -framework CoreVideo -framework IOSurface -framework Foundation -framework WebKit \
    -framework Security -framework PhotosUI -framework Photos -framework AVFoundation
cp "$H/ios/app/Info.plist" "$APP/Info.plist"
if [ -n "$FEEGA_API_URL" ]; then /usr/libexec/PlistBuddy -c "Add :FeegaApiUrl string $FEEGA_API_URL" "$APP/Info.plist" 2>/dev/null || /usr/libexec/PlistBuddy -c "Set :FeegaApiUrl $FEEGA_API_URL" "$APP/Info.plist"; fi
if [ -n "$FEEGA_SUPABASE_URL" ]; then /usr/libexec/PlistBuddy -c "Add :FeegaSupabaseUrl string $FEEGA_SUPABASE_URL" "$APP/Info.plist" 2>/dev/null || /usr/libexec/PlistBuddy -c "Set :FeegaSupabaseUrl $FEEGA_SUPABASE_URL" "$APP/Info.plist"; fi
if [ -n "$FEEGA_SUPABASE_ANON_KEY" ]; then /usr/libexec/PlistBuddy -c "Add :FeegaSupabaseAnonKey string $FEEGA_SUPABASE_ANON_KEY" "$APP/Info.plist" 2>/dev/null || /usr/libexec/PlistBuddy -c "Set :FeegaSupabaseAnonKey $FEEGA_SUPABASE_ANON_KEY" "$APP/Info.plist"; fi
xcrun --sdk iphonesimulator codesign -s - --force --generate-entitlement-der --entitlements "$H/ios/app/Feega.entitlements" "$APP" >/dev/null
echo "$APP"
