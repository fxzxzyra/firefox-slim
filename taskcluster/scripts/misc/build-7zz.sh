#!/bin/bash
set -x -e -v

# This script is for building 7-zip.
PROJECT=7zz

patch --binary -d ${MOZ_FETCHES_DIR}/${PROJECT} -p1 < $(dirname $0)/7zz.patch

cd ${MOZ_FETCHES_DIR}/${PROJECT}

export PATH="$MOZ_FETCHES_DIR/clang/bin:$PATH"
# Replace CR/LF line endings with Unix LF endings
find . -name "*.mak" -exec sed -i 's/\r$//' {} \;
pushd CPP/7zip/Bundles/Alone2
make -f ../../cmpl_clang.mak MY_ARCH="--sysroot=$MOZ_FETCHES_DIR/sysroot-x86_64-linux-gnu" LDFLAGS_STATIC_3=-fuse-ld=lld
popd

mkdir ${PROJECT}
mv CPP/7zip/Bundles/Alone2/b/c/${PROJECT} ${PROJECT}/${PROJECT}

tar -acf ${PROJECT}.tar.zst ${PROJECT}

mkdir -p $UPLOAD_DIR
mv ${PROJECT}.tar.zst $UPLOAD_DIR
