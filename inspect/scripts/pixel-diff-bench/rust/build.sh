#!/bin/sh
set -e
cd "$(dirname "$0")"
OUT=${OUT:-target/wasm}
mkdir -p "$OUT"
RUSTFLAGS="-C link-arg=--no-entry -C link-arg=--export=__heap_base" cargo build --release --target wasm32-unknown-unknown
cp target/wasm32-unknown-unknown/release/pixel_diff_wasm.wasm "$OUT/rust.wasm"
RUSTFLAGS="-C target-feature=+simd128 -C link-arg=--no-entry -C link-arg=--export=__heap_base" cargo build --release --target wasm32-unknown-unknown --target-dir target/simd
cp target/simd/wasm32-unknown-unknown/release/pixel_diff_wasm.wasm "$OUT/rust-simd.wasm"
