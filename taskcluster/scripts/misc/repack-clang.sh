#!/bin/bash
set -x -e -v

shopt -s nullglob

# Repack Clang with the Linux and WASI compiler runtimes.

cd $MOZ_FETCHES_DIR

# We have a clang toolchain in $MOZ_FETCHES_DIR/clang
# We have some compiler-rts in $MOZ_FETCHES_DIR/compiler-rt*
# We copy the compiler runtimes into clang/lib/clang/$version/.
clang_ver_dir=$(echo clang/lib/clang/*/include)
clang_ver_dir=${clang_ver_dir%/include}
[ -n "$clang_ver_dir" ] && for c in compiler-rt*; do
  find $c -mindepth 1 -type d | while read d; do
    mkdir -p "$clang_ver_dir/${d#$c/}"
    find $d -mindepth 1 -maxdepth 1 -not -type d | while read f; do
      target_file="$clang_ver_dir/${f#$c/}"
      if [ -f "$target_file" ] && ! diff -q "$f" "$target_file" 2>/dev/null; then
        echo "Cannot copy $f because it is already in ${target_file%/*}" >&2 && exit 1
      fi
      cp "$f" "$target_file"
    done
  done
done

if [ -n "$UPLOAD_DIR" ]; then
  tar caf clang.tar.zst clang
  mkdir -p $UPLOAD_DIR
  mv clang.tar.zst $UPLOAD_DIR
fi
