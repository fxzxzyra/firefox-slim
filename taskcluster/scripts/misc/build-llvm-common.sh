#!/bin/sh

set -e -x

artifact=$(basename $TOOLCHAIN_ARTIFACT)
dir=${artifact%.tar.*}
what=$1
shift
install=$1
shift
target=$1
shift

clang=$MOZ_FETCHES_DIR/clang/bin/clang

arch=${target%-unknown-linux-gnu}
if [ "$arch" = "$target" ]; then
  echo $target is not supported yet
  exit 1
fi

if [ -d "$MOZ_FETCHES_DIR/sysroot" ]; then
  sysroot=$MOZ_FETCHES_DIR/sysroot
else
  sysroot=$MOZ_FETCHES_DIR/sysroot-$arch-linux-gnu
fi
if [ "$arch" = i686 ]; then
  EXTRA_CMAKE_FLAGS="
    $EXTRA_CMAKE_FLAGS
    -DLLVM_TABLEGEN=$MOZ_FETCHES_DIR/clang/bin/llvm-tblgen
  "
fi
EXTRA_CMAKE_FLAGS="
  $EXTRA_CMAKE_FLAGS
  -DCMAKE_SYSROOT=$sysroot
  -DCMAKE_LINKER=$MOZ_FETCHES_DIR/clang/bin/ld.lld
  -DCMAKE_EXE_LINKER_FLAGS=-fuse-ld=lld
  -DCMAKE_SHARED_LINKER_FLAGS=-fuse-ld=lld
  -DLLVM_ENABLE_TERMINFO=OFF
  -DCMAKE_C_COMPILER=$clang
  -DCMAKE_CXX_COMPILER=$clang++
  -DCMAKE_AR=$MOZ_FETCHES_DIR/clang/bin/llvm-ar
  -DCMAKE_RANLIB=$MOZ_FETCHES_DIR/clang/bin/llvm-ranlib
"

mkdir build
cd build

for patchfile in "$@"; do
  case $patchfile in
  *.json)
      jq -r '.patches[]' $GECKO_PATH/$patchfile | while read p; do
        patch -d $MOZ_FETCHES_DIR/llvm-project -p1 < $GECKO_PATH/$(dirname $patchfile)/$p
      done
      ;;
  *)
      patch -d $MOZ_FETCHES_DIR/llvm-project -p1 < $GECKO_PATH/$patchfile
      ;;
  esac
done

eval cmake \
  $MOZ_FETCHES_DIR/llvm-project/$what \
  -GNinja \
  -DCMAKE_C_COMPILER_TARGET=$target \
  -DCMAKE_CXX_COMPILER_TARGET=$target \
  -DCMAKE_ASM_COMPILER_TARGET=$target \
  -DCMAKE_BUILD_TYPE=Release \
  -DCMAKE_INSTALL_PREFIX=${PWD}/${dir} \
  -DLLVM_ENABLE_ASSERTIONS=OFF \
  -DLLVM_ENABLE_ZSTD=OFF \
  -DLLVM_CONFIG_PATH=$MOZ_FETCHES_DIR/clang/bin/llvm-config \
  $EXTRA_CMAKE_FLAGS

ninja -v $install

tar caf "$artifact" "$dir"

mkdir -p "$UPLOAD_DIR"
mv "$artifact" "$UPLOAD_DIR"
