#!/usr/bin/env bash
# Compiles AnTT for the browser and packs it with its library into public/antt/. See README.md. Takes about an hour and
# 10 GB of disk. Needs git, rustup and Node; the binaryen package is fetched for wasm-opt.
#   antt/build.sh WORK-FOLDER
set -euo pipefail
here=$(cd "$(dirname "$0")" && pwd)
work=${1:?a folder to work in}
COMMIT=3237c1496
mkdir -p "$work" && cd "$work"
[ -d rattle ] || git clone https://github.com/anthropics/rattle rattle
git -C rattle checkout -q "$COMMIT"
src=$work/rattle/antt
if [ ! -d "$src/web" ]; then
  (cd "$src" && patch -p1 < "$here/antt.patch")
  cp -r "$here/shim" "$src/libc-shim"
  cp -r "$here/web" "$src/web"
fi
cd "$src"
toolchain=$(sed -n 's/^channel = "\(.*\)"/\1/p' rust-toolchain.toml)
rustup toolchain install "$toolchain" --profile minimal --component rust-src --target wasm32-wasip1
export RUSTFLAGS="-Cpanic=unwind -Ctarget-feature=+exception-handling -Clink-arg=-zstack-size=33554432 -Clink-arg=--max-memory=2147483648"
cargo build --profile web -Zbuild-std=std,panic_unwind --target wasm32-wasip1 -p antt-web
cd "$work"
# Only strips what isn't needed. (-Os had made nothing after a quarter of an hour; with --all-features wasm-opt writes
# imports in a form that browsers don't read yet.)
npm install --no-save --prefix "$work/binaryen" binaryen@134
node --stack-size=60000 --max-old-space-size=8000 binaryen/node_modules/binaryen/bin/wasm-opt \
  "$src/target/wasm32-wasip1/web/antt.wasm" -o antt.wasm \
  --mvp-features --enable-bulk-memory --enable-bulk-memory-opt --enable-sign-ext --enable-mutable-globals \
  --enable-nontrapping-float-to-int --enable-exception-handling --enable-reference-types --enable-multivalue \
  --enable-call-indirect-overlong --strip-debug --strip-producers --strip-target-features
node "$here/pack.mjs" "$src" antt.wasm
