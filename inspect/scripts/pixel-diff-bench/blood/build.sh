#!/bin/sh
set -e
HERE=$(cd "$(dirname "$0")" && pwd)
: "${BLOOD:?path to the blood binary}"
: "${BLOOD_CC:?clang with the wasm32 target}"
: "${BLOOD_WASM_LD:?wasm-ld}"
OUT=${OUT:-$HERE/../rust/target/wasm}
mkdir -p "$OUT"
export BLOOD_CC BLOOD_WASM_LD
for variant in scalar simd; do
  entry=pixel.diff.root
  [ "$variant" = simd ] && entry=pixel.diff.simd.root
  (cd "$HERE/$variant" && "$BLOOD" build "$entry" -o "$OUT/blood-$variant.wasm" --cdylib --target wasm32-unknown-unknown --release --opt 3 --lto full)
done
