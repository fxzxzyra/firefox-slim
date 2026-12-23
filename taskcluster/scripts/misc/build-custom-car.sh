#!/bin/bash
set -x -e -v

# This script is for building a custom version of chromium-as-release

# Artifact name comes from the toolchain metadata.
ARTIFACT_NAME=$(basename $TOOLCHAIN_ARTIFACT)

# Use the arguments as the build config for gn
CONFIG=$(echo $* | tr -d "'")

mkdir custom_car
cd custom_car
CUSTOM_CAR_DIR=$PWD

# Setup depot_tools
git clone https://chromium.googlesource.com/chromium/tools/depot_tools.git

export PATH="$PATH:$CUSTOM_CAR_DIR/depot_tools"
# Bug 1901936 changes to config upstream for depot tools path
export XDG_CONFIG_HOME=$CUSTOM_CAR_DIR

# Log the current revision of depot tools for easier tracking in the future
DEPOT_TOOLS_REV=$(cd depot_tools && git rev-parse HEAD && cd ..)
echo "Current depot_tools revision: $DEPOT_TOOLS_REV"

# Bootstrap the hermetic Python wrapper before fetching the checkout.
ensure_bootstrap

# Get chromium source code and dependencies
mkdir chromium
cd chromium

fetch --no-history --nohooks chromium

# Setup the .gclient file to ensure pgo profiles are downloaded.
# For some reason we need to set --name flag even though it already exists.
# Currently the gclient.py file does NOT recognize --custom-var as it's own argument
gclient config --name src "https://chromium.googlesource.com/chromium/src.git" --custom-var="checkout_pgo_profiles=True" --unmanaged

cd src

# Log the current revision of the chromium src for easier tracking in the future
CHROMIUM_REV=$(git rev-parse HEAD)
echo "Current chromium revision: $CHROMIUM_REV"

# Initialize CIPD before running hooks.
source ./third_party/depot_tools/cipd_bin_setup.sh
cipd_bin_setup

# Now we can run hooks and fetch PGO + everything else
gclient runhooks

# PGO data should be in src/chrome/build/pgo_profiles/
# with a name like "chrome-{OS}-<some unique identifier>"
export PGO_DATA_DIR="$CUSTOM_CAR_DIR/chromium/src/chrome/build/pgo_profiles"
for entry in "$PGO_DATA_DIR"/*
do
  if [ -f "$entry" ]; then
    if [[ "$entry" == *chrome-linux-main* ]]; then
        echo "Found the correct profdata"
        export PGO_DATA_PATH="$entry"
        break
    fi
  fi
done

CONFIG=$(echo $CONFIG pgo_data_path='"'$PGO_DATA_PATH'"')

gn gen out/Default --args="$CONFIG"
autoninja -C out/Default chrome

# Remove intermediate build files before packaging.
rm -rf out/Default/.ninjadeps
rm -rf out/Default/*_deps
rm -rf out/Default/gen/*
rm -rf out/Default/obj/*
rm -rf out/Default/thinlto-cache
rm -rf out/Default/*/gen/*
rm -rf out/Default/*/obj/*

# Package the build and upload it
cd ..
mkdir chromium

mv src/out/Default chromium
chmod -R +x chromium

tar -c chromium | python3 $GECKO_PATH/taskcluster/scripts/misc/zstdpy > $ARTIFACT_NAME

mkdir -p $UPLOAD_DIR
mv "$ARTIFACT_NAME" "$UPLOAD_DIR"
