#!/bin/zsh
set -e
HERE=${0:a:h}
BUILT=${HERE:h:h:h}/npx/dist
OUT=${1:?folder for the host}
ARCH=${2:-${${(M)$(uname -m):#arm64}:-x64}}

rm -rf $OUT
mkdir -p $OUT/bin
cp -R $BUILT/ $OUT
rm $OUT/cli.cjs
VERSION=$(sed -n 's/.*"version": \("[^"]*"\).*/\1/p' $BUILT/package.json)
if [[ ${FEEGA_HOST_JS:-0} == 1 ]]; then
  bun build --minify --target=node \
    --define __dirname=globalThis.feegaHome --define FEEGA_VERSION=$VERSION \
    --external '@babel/preset-*' \
    $HERE/start.js --outfile $OUT/feega-host.js
else
  bun build --compile --minify --target=bun-darwin-$ARCH \
    --define __dirname=globalThis.feegaHome --define FEEGA_VERSION=$VERSION \
    --external '@babel/preset-*' \
    $HERE/start.js --outfile $OUT/feega-host
fi
node $HERE/../../../scripts/p2p-addon.mjs darwin-$ARCH $OUT
cp $HERE/{node,npm,leave.js} $OUT/bin
cp $HERE/npm $OUT/bin/npx
[[ ${FEEGA_HOST_JS:-0} == 1 ]] || codesign --force --sign - $OUT/feega-host
