#!/bin/zsh
set -e
HERE=${0:a:h}
ROOT=$HERE/../..
OUT=${OUT:-$HOME/.cache/feega-tauri}
APP="$OUT/Feega Tauri Experiment.app"

(cd $ROOT && npm install --no-audit --no-fund)
(cd $ROOT/npx && npm run build)

pkill -f "^$APP/" || true
while pgrep -f "^$APP/" > /dev/null; do sleep 0.2; done

$HERE/bundle.sh $OUT
open "$APP"
