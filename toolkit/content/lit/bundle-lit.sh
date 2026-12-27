#!/bin/bash
set -euo pipefail
export HUSKY=0

owner_dir="$(cd -- "$(dirname -- "$0")" && pwd)"
topsrcdir="$(cd -- "$owner_dir/../../.." && pwd)"
source_dir="$topsrcdir/third_party/lit"
tmp_root="$(mktemp -d)"
trap 'rm -rf -- "$tmp_root"' EXIT

cp -a -- "$source_dir" "$tmp_root/lit"
cd -- "$tmp_root/lit"
git init -q
git apply -v -- "$owner_dir"/*.patch
"$topsrcdir/mach" npm ci
"$topsrcdir/mach" npm run build

lit_version="$(python3 -c 'import json, sys; print(json.load(open(sys.argv[1]))["version"])' packages/lit/package.json)"
test -f packages/lit/lit-all.min.js
test -f LICENSE
cd -- "$topsrcdir"
./mach npm install "lit@$lit_version" --save-dev --save-exact

rm -rf -- "$source_dir"
mkdir -- "$source_dir"
cp -- "$tmp_root/lit/packages/lit/lit-all.min.js" "$source_dir/lit.all.mjs"
cp -- "$tmp_root/lit/LICENSE" "$source_dir/LICENSE"
