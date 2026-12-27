#!/usr/bin/env bash
set -euo pipefail

APK="$1"
SHOTS="$2"
APP="app.feega.mobile"
START_WAIT_S=25
SCREEN_WAIT_S=8

mkdir -p "$SHOTS"

shot() {
  adb exec-out screencap -p > "$SHOTS/$1.png"
  adb shell uiautomator dump /sdcard/screen.xml > /dev/null || true
  adb pull /sdcard/screen.xml "$SHOTS/$1.xml" > /dev/null || true
}

alive() {
  if ! adb shell pidof "$APP" > /dev/null; then
    adb logcat -d -b crash > "$SHOTS/crash.txt"
    cat "$SHOTS/crash.txt"
    echo "the app stopped at: $1"
    exit 1
  fi
}

adb install -r "$APK"
adb logcat -c
adb shell monkey -p "$APP" -c android.intent.category.LAUNCHER 1 > /dev/null
sleep "$START_WAIT_S"
shot 1-start
alive start

for screen in login email connect; do
  adb shell am start -W -a android.intent.action.VIEW -d "feega-mobile://$screen" "$APP" > /dev/null
  sleep "$SCREEN_WAIT_S"
  shot "2-$screen"
  alive "$screen"
done

adb shell input keyevent KEYCODE_BACK
sleep 3
shot 3-back

adb logcat -d -s ReactNativeJS:V AndroidRuntime:E > "$SHOTS/log.txt"
grep -E "FATAL|Unhandled|TypeError|ReferenceError" "$SHOTS/log.txt" && exit 1
echo "started, opened every screen, no crash"
