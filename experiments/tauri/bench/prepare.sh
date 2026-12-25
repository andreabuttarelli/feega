#!/bin/zsh
set -e
HERE=${0:a:h}
ROOT=${HERE:h:h:h}
OUT=${LAB_DIR:?set LAB_DIR to a folder outside Documents, Desktop and Downloads}
SITE_MODULES=${SITE_MODULES:?set SITE_MODULES to an installed landing/node_modules}
APP="$OUT/Feega Tauri Experiment.app"

mkdir -p $OUT/repo/src/lib "$APP/Contents/MacOS"
cp $HERE/../target/release/feega-tauri-experiment "$APP/Contents/MacOS/"
cat > "$APP/Contents/Info.plist" <<P
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
<key>CFBundleExecutable</key><string>feega-tauri-experiment</string>
<key>CFBundleIdentifier</key><string>app.feega.experiment.tauri</string>
<key>CFBundleName</key><string>Feega Tauri Experiment</string>
<key>CFBundlePackageType</key><string>APPL</string>
<key>NSHighResolutionCapable</key><true/>
<key>NSAppTransportSecurity</key><dict><key>NSAllowsLocalNetworking</key><true/></dict>
</dict></plist>
P

if [[ ! -d $OUT/repo/landing ]]; then
  cp -Rc $ROOT/landing $OUT/repo/landing
  cp -Rc $SITE_MODULES $OUT/repo/landing/node_modules
  cp -Rc $ROOT/packages $OUT/repo/packages
  cp -Rc $ROOT/node_modules $OUT/repo/node_modules
  cp -Rc $ROOT/src/lib/content $OUT/repo/src/lib/content
  mkdir -p $OUT/repo/inspect
  cp -Rc $ROOT/inspect/src $OUT/repo/inspect/src
  cp -c $ROOT/package.json $ROOT/tsconfig.json $OUT/repo/
  python3 $HERE/mark-site.py $OUT/repo/landing/src/app.html
fi

rm -rf $OUT/bench $OUT/npx $OUT/desktop $OUT/electron-min
mkdir -p $OUT/npx $OUT/desktop
cp -R $HERE $OUT/bench
cp -R $HERE/../electron-min $OUT/electron-min
cp -Rc $ROOT/npx/dist $OUT/npx/dist
cp -Rc $ROOT/desktop/{dist,build,node_modules,package.json} $OUT/desktop/
[[ -d $OUT/repo/.git ]] || { print node_modules > $OUT/repo/.gitignore; git -C $OUT/repo init -q; }
codesign --force --sign - "$APP"
