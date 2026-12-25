#!/bin/zsh
set -e
HERE=${0:a:h}
BUILT=$HERE/../../npx/dist
PROJECT=${1:?usage: run.sh <project folder>}
OUT=${OUT:-$HOME/.cache/feega-tauri}

[[ -f $BUILT/cli.cjs ]] || { print "Build the editor first: see README.md"; exit 1; }
mkdir -p $OUT/user $OUT/home $OUT/runs
rm -rf $OUT/dist
cp -R $BUILT $OUT/dist
$HERE/bundle.sh $OUT
open -n -a "$OUT/Feega Tauri Experiment.app" \
  --env PATH="$PATH" --env FEEGA_LAYOUT=chat --env FEEGA_HOME=$OUT/home --env FEEGA_RUNS_DIR=$OUT/runs \
  --env PROTO_NODE="$(whence -p node)" --env PROTO_CLI=$OUT/dist/cli.cjs --env PROTO_PROJECT=${PROJECT:a} --env PROTO_DATA=$OUT/user \
  --stdout $OUT/log --stderr $OUT/err
print "Log: $OUT/log"
