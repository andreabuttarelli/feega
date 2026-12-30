#!/bin/bash
set -euo pipefail

PACKAGE=app.feega.mobile
OLD=$1
NEW=$2
FOREIGN=$3
SITE=site
PORT=8000

mkdir -p "$SITE"
python3 -m http.server "$PORT" --directory "$SITE" > server.log 2>&1 &
trap 'kill %1; adb logcat -d -s FeegaUpdate:V ReactNativeJS:V AndroidRuntime:E PackageInstaller:V PackageInstallerSession:V > update.log' EXIT

installed() {
  adb shell dumpsys package "$PACKAGE" | sed -n 's/.*versionCode=\([0-9]*\).*/\1/p' | head -1
}

offer() {
  cp "$1" "$SITE/feega.apk"
  printf '{"versionCode":2,"version":"2.0.0","file":"/feega.apk","sha256":"%s"}' "$2" > "$SITE/latest.json"
}

hash_of() {
  sha256sum "$1" | cut -d' ' -f1
}

open_and_leave() {
  adb shell am force-stop "$PACKAGE"
  adb shell monkey -p "$PACKAGE" -c android.intent.category.LAUNCHER 1 > /dev/null
  sleep 25
  adb shell input keyevent HOME
}

expect() {
  local found
  found=$(installed)
  if [ "$found" != "$2" ]; then
    echo "FAILED $1: installed $found, wanted $2"
    exit 1
  fi
  echo "ok $1: installed $found"
}

allow() {
  adb shell appops set "$PACKAGE" REQUEST_INSTALL_PACKAGES "$1"
}

adb install "$OLD"
adb logcat -c

offer "$NEW" "$(hash_of "$NEW")"
open_and_leave
sleep 45
expect 'without the permission nothing changes' 1

allow allow
offer "$NEW" "$(hash_of "$OLD")"
open_and_leave
sleep 45
expect 'a changed file is refused' 1

offer "$FOREIGN" "$(hash_of "$FOREIGN")"
open_and_leave
sleep 45
expect 'a file signed by someone else is refused' 1

offer "$NEW" "$(hash_of "$NEW")"
adb shell am force-stop "$PACKAGE"
adb shell monkey -p "$PACKAGE" -c android.intent.category.LAUNCHER 1 > /dev/null
sleep 60
expect 'nothing changes while Feega is in use' 1

adb shell input keyevent HOME
for _ in $(seq 1 30); do
  [ "$(installed)" = 2 ] && break
  sleep 3
done
expect 'the new version installs by itself' 2

sleep 15
adb shell monkey -p "$PACKAGE" -c android.intent.category.LAUNCHER 1 > /dev/null
sleep 20
adb exec-out screencap -p > open-updated.png
if ! adb shell dumpsys window | grep mCurrentFocus | grep -q "$PACKAGE"; then
  echo 'FAILED the new version is not on screen'
  exit 1
fi
echo 'ok the new version opens'

adb shell am force-stop "$PACKAGE"
offer "$NEW" "$(hash_of "$NEW")"
open_and_leave
sleep 30
expect 'the same version is not installed twice' 2
