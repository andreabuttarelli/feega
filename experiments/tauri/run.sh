#!/bin/zsh
set -e
HERE=${0:a:h}
BUILT=$HERE/../../npx/dist
PROJECT=$1
OUT=${OUT:-$HOME/.cache/feega-tauri}

[[ -f $BUILT/cli.cjs ]] || { print "Build the editor first: see README.md"; exit 1; }
mkdir -p $OUT/user $OUT/home $OUT/runs
$HERE/bundle.sh $OUT
open -n -a "$OUT/Feega Tauri Experiment.app" \
  --env PATH="$PATH" --env FEEGA_HOME=$OUT/home --env FEEGA_RUNS_DIR=$OUT/runs \
  --env FEEGA_DESKTOP_DATA=$OUT/user \
  --stdout $OUT/log --stderr $OUT/err ${PROJECT:+--args ${PROJECT:a}}
print "Log: $OUT/log"
