#!/bin/sh
set -e
cd "$(dirname "$0")"
OUT=${OUT:-target/wasm}
LINK="-C link-arg=--no-entry -C link-arg=--export=__heap_base"
mkdir -p "$OUT"
build() {
  name=$1
  flags=$2
  features=$3
  RUSTFLAGS="$flags $LINK" cargo build --release --target wasm32-unknown-unknown --target-dir "target/$name" ${features:+--features $features}
  cp "target/$name/wasm32-unknown-unknown/release/pixel_diff_wasm.wasm" "$OUT/$name.wasm"
}
build rust "" ""
build rust-simd "-C target-feature=+simd128" ""
build rust-safe "-C overflow-checks=yes" safe
build rust-simd-safe "-C overflow-checks=yes -C target-feature=+simd128" safe
