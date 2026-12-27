#!/bin/zsh
HERE=${0:a:h}
APP="${LAB_DIR:?}/Feega Tauri Experiment.app"
(cd $HERE/.. && CARGO_BUILD_JOBS=3 nice -n 19 cargo build --release) || exit 1
cp $HERE/../target/release/feega-tauri-experiment "$APP/Contents/MacOS/"
codesign --force --sign - "$APP"
cp $HERE/*.* $LAB_DIR/bench/
