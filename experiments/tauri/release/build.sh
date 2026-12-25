#!/bin/zsh
set -e
ARCH=${1:?usage: build.sh <arm64|x64> [extra tauri config]}
HERE=${0:a:h:h}
ROOT=${HERE:h:h}
typeset -A TRIPLES=(arm64 aarch64-apple-darwin x64 x86_64-apple-darwin)
TRIPLE=${TRIPLES[$ARCH]:?unknown arch $ARCH}
STAGE=$HERE/target/stage
BUNDLE=$HERE/target/$TRIPLE/release/bundle
ARTIFACTS=$HERE/target/artifacts
HELPER="Feega Dictation.app"
ENTITLEMENTS=$ROOT/desktop/build/entitlements.mac.plist
TAURI=(${=TAURI:-npx --yes @tauri-apps/cli@2.13.1})
export APPLE_SIGNING_IDENTITY=${APPLE_SIGNING_IDENTITY:--}

$HERE/host/build.sh $STAGE/host $ARCH

[[ -d $ROOT/native/dictation/$HELPER ]] || node $ROOT/scripts/build-dictate.mjs
rm -rf $STAGE/dictation
mkdir -p $STAGE/dictation
ditto "$ROOT/native/dictation/$HELPER" "$STAGE/dictation/$HELPER"

SIGN=(codesign --force --options runtime --entitlements $ENTITLEMENTS --sign $APPLE_SIGNING_IDENTITY)
[[ $APPLE_SIGNING_IDENTITY == - ]] || SIGN+=(--timestamp)
for nested in $STAGE/host/feega-host $STAGE/host/**/*.node(N) "$STAGE/dictation/$HELPER"; do
  $SIGN "$nested"
done

rm -rf $BUNDLE
(cd $HERE && $TAURI build --target $TRIPLE --config tauri.release.conf.json ${2:+--config} $2)

mkdir -p $ARTIFACTS
rm -f $ARTIFACTS/Feega-mac-$ARCH.*(N)
ditto -c -k --keepParent $BUNDLE/macos/Feega.app $ARTIFACTS/Feega-mac-$ARCH.zip
cp $BUNDLE/dmg/*.dmg $ARTIFACTS/Feega-mac-$ARCH.dmg
for suffix in app.tar.gz app.tar.gz.sig; do
  [[ ! -f $BUNDLE/macos/Feega.$suffix ]] || cp $BUNDLE/macos/Feega.$suffix $ARTIFACTS/Feega-mac-$ARCH.$suffix
done
