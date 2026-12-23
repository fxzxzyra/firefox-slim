#!/bin/bash
# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL was not distributed with this
# file, You can obtain one at http://mozilla.org/MPL/2.0/.
set -x -e -v

export TARGET="$1"

cd $GECKO_PATH

if [ "$TARGET" = "aarch64-unknown-linux-musl" ]; then
  RUSTFLAGS="-C linker=$MOZ_FETCHES_DIR/clang/bin/clang -C link-arg=--target=$TARGET -C link-arg=-fuse-ld=lld"
fi

export PATH="$MOZ_FETCHES_DIR/rustc/bin:$PATH"

cd $GECKO_PATH/testing/geckodriver

cp $GECKO_PATH/.cargo/config.toml.in $GECKO_PATH/.cargo/config.toml

export RUSTFLAGS="-Dwarnings $RUSTFLAGS"
cargo build --frozen --verbose --release --target "$TARGET"

cd $GECKO_PATH
cp target/$TARGET/release/geckodriver .

mkdir -p $UPLOAD_DIR

tar -acf geckodriver.tar.gz geckodriver
cp geckodriver.tar.gz $UPLOAD_DIR
