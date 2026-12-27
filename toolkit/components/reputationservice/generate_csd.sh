#!/usr/bin/env bash

# Update the Chromium application-reputation protocol and regenerate its C++
# bindings with the protoc version selected by modules/protobuf/moz.yaml.

set -euo pipefail

task_top_src_dir=$(cd "$(dirname "${BASH_SOURCE[0]}")/../../.." && pwd)
CSD_PROTO_URL="https://chromium.googlesource.com/chromium/src/+/main/components/safe_browsing/core/common/proto/csd.proto?format=TEXT"
CSD_PATH="$task_top_src_dir/toolkit/components/reputationservice/chromium/chrome/common/safe_browsing"

task_proto_file=$(mktemp)
trap 'rm -f "$task_proto_file"' EXIT
curl --fail --location --silent --show-error "$CSD_PROTO_URL" | base64 --decode > "$task_proto_file"
mv "$task_proto_file" "$CSD_PATH/csd.proto"

"$task_top_src_dir/mach" python \
  "$task_top_src_dir/modules/protobuf/scripts/protoc_wrapper.py" \
  -I "$CSD_PATH" --cpp_out "$CSD_PATH" "$CSD_PATH/csd.proto"
