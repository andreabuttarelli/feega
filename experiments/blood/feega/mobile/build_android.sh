#!/bin/sh
set -e
H=$(cd "$(dirname "$0")" && pwd)
R=$(cd "$H/../.." && pwd)
SDK="${ANDROID_HOME:-${ANDROID_SDK_ROOT:-$HOME/Library/Android/sdk}}"
if [ -n "${JAVA_HOME:-}" ] && [ -x "$JAVA_HOME/bin/javac" ]; then
    JAVAC="$JAVA_HOME/bin/javac"
    JAVA_BIN="$JAVA_HOME/bin"
    KEYTOOL="$JAVA_HOME/bin/keytool"
elif [ -x "/Applications/Android Studio.app/Contents/jbr/Contents/Home/bin/javac" ]; then
    JBR="/Applications/Android Studio.app/Contents/jbr/Contents/Home"
    JAVAC="$JBR/bin/javac"
    JAVA_BIN="$JBR/bin"
    KEYTOOL="$JBR/bin/keytool"
elif [ -x "$(command -v javac 2>/dev/null)" ] && [ -x "$(command -v java 2>/dev/null)" ] && [ -x "$(command -v keytool 2>/dev/null)" ]; then
    JAVAC=$(command -v javac)
    JAVA_BIN=$(dirname "$(command -v java)")
    KEYTOOL=$(command -v keytool)
else
    echo "Java not found: set JAVA_HOME or install a JDK" >&2
    exit 1
fi
export PATH="$JAVA_BIN:$PATH"
export JAVA_HOME="${JAVA_HOME:-$(cd "$JAVA_BIN/.." && pwd)}"
[ -d "$SDK" ] || { echo "Android SDK not found: $SDK" >&2; exit 1; }
BUILD_TOOLS="$SDK/build-tools/$(ls -1 "$SDK/build-tools" | sort -V | tail -1)"
PLATFORM="$SDK/platforms/$(ls -1 "$SDK/platforms" | sort -V | tail -1)"
ANDROID_JAR="$PLATFORM/android.jar"
TARGET_SDK=$(basename "$PLATFORM" | sed 's/^android-//' | sed 's/\..*$//')
NDK_VERSION=$(ls -1 "$SDK/ndk" 2>/dev/null | sort -V | tail -1 || true)
if [ -n "$NDK_VERSION" ]; then
    export ANDROID_NDK_HOME="$SDK/ndk/$NDK_VERSION"
fi
export ANDROID_HOME="$SDK"
export ANDROID_SDK_ROOT="$SDK"
A="$H/android/build"
P="$A/pkg"
rm -rf "$P" "$A/classes" "$A/dex" "$A/apkroot"
mkdir -p "$P/src/kit" "$P/host" "$P/include/mac" "$A/classes" "$A/dex" "$A/apkroot/lib/arm64-v8a"
cp "$R"/svelte-blood/kit/ui/*.blood "$P/src/kit/"
cp "$R"/feega/src/mobile*.blood "$R"/feega/src/icons.blood "$R"/feega/src/brand.blood "$H/android/mobile_android.blood" "$P/src/"
cp "$H/android/package.blood" "$P/"
cp "$H/android/host/android_host.c" "$P/host/"
UI=$(for d in "${BLOOD_PKG_CACHE:-$HOME/.cache/blood/v1/pkgs}"/*/; do
    if [ -f "$d/package.blood" ] && grep -q 'name: "ui"' "$d/package.blood"; then
        echo "$d"
        break
    fi
done)
[ -n "$UI" ] || { echo "ui toolchain package not found" >&2; exit 1; }
cp "$UI/ui_host_abi.h" "$UI/ui_host_abi_gen.h" "$UI/ui_clips.h" "$P/include/"
cp "$UI/mac/ui_types.h" "$P/include/mac/"
cd "$P"
[ -f package.lock ] || blood pkg lock --offline
blood test src/mobile_android.blood
blood build app.mobile.blood_android_open --target android-arm64 --emit cdylib -o "$A/libfeega.so"
"$JAVAC" -source 8 -target 8 -Xlint:-options -classpath "$ANDROID_JAR" -d "$A/classes" \
    "$H/android/java/app/feega/mobile/BloodActivity.java" \
    "$H/android/java/app/feega/mobile/BloodView.java" \
    "$H/android/java/app/feega/mobile/BloodDraw.java"
"$BUILD_TOOLS/d8" --lib "$ANDROID_JAR" --min-api 24 --output "$A/dex" $(find "$A/classes" -name '*.class')
"$BUILD_TOOLS/aapt2" link --manifest "$H/android/AndroidManifest.xml" -I "$ANDROID_JAR" \
    --min-sdk-version 24 --target-sdk-version "$TARGET_SDK" -o "$A/unsigned.apk"
cp "$A/dex/classes.dex" "$A/apkroot/classes.dex"
cp "$A/libfeega.so" "$A/apkroot/lib/arm64-v8a/libfeega.so"
(cd "$A/apkroot" && zip -q -r "$A/unsigned.apk" classes.dex lib)
"$BUILD_TOOLS/zipalign" -f 4 "$A/unsigned.apk" "$A/aligned.apk"
KS="$A/debug.keystore"
if [ ! -f "$KS" ]; then
    "$KEYTOOL" -genkeypair -keystore "$KS" -storepass android -alias androiddebugkey \
        -keypass android -keyalg RSA -keysize 2048 -validity 10000 \
        -dname "CN=Android Debug,O=Android,C=US" >/dev/null 2>&1
fi
"$BUILD_TOOLS/apksigner" sign --ks "$KS" --ks-pass pass:android --key-pass pass:android \
    --out "$A/Feega.apk" "$A/aligned.apk"
echo "$A/Feega.apk"
