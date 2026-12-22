#!/usr/bin/env python3

# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL was not distributed with this
# file, You can obtain one at http://mozilla.org/MPL/2.0/.

# Build and run wrench with off-screen software rendering (OSMesa/LLVMpipe)
# for platform-independent results. This is good for running reference tests.
#
# Usage: headless.py ARGS
#
# Pass ARGS through to wrench, after '--headless' and '--no-scissor'.
#
# Environment variables:
#
# WRENCH_HEADLESS_TARGET: If set, don't rebuild wrench. Instead, the value should
#     be the path to an already-built cargo 'target' directory. This is useful
#     for reusing a prebuilt wrench.
#
# CARGOFLAGS: Extra flags to be passed to 'cargo build'. Split on whitespace.
#
# OPTIMIZED: This script uses the release build by default, but if this variable
#     is set to '0' or 'false', the script uses the debug build.
#
# DEBUGGER: If set, run wrench under a debugger. Permitted values are 'rr' (run
#     under 'rr record'), or 'gdb', 'rust-gdb', or 'cgdb' (run under the given
#     debugger, and arrange to supply ARGS to the wrench debuggee, not the
#     debugger)
#
# MESA_SHADER_CACHE_DIR: Honoured by Mesa itself. If unset, this script points
#     it inside the target directory, to keep the vendored OSMesa away from the
#     system Mesa's shader cache (see set_osmesa_env)

import os
import subprocess
import sys
from os import path
from glob import glob


def find_dep_path_newest(package, bin_path):
    candidates = glob(path.join(bin_path, "build", package + "-*"))
    candidates = (p for p in candidates if path.exists(path.join(p, "out")))
    return max(candidates, key=lambda p: (path.getmtime(p), p), default=None)


def set_osmesa_env(bin_path):
    """Select isolated OSMesa/llvmpipe for headless rendering."""
    # The vendored OSMesa predates Mesa's 32-byte BLAKE3 cache keys, so it sizes
    # the shader cache index for 20-byte SHA-1 keys and truncates a newer Mesa's
    # index on open. That SIGBUSes any process which already has the longer
    # mapping, so don't let it share a cache with the system Mesa. It is old
    # enough to only know MESA_GLSL_CACHE_DIR, so set both spellings.
    cache_dir = path.abspath(path.join(bin_path, 'mesa-shader-cache'))
    os.environ.setdefault("MESA_SHADER_CACHE_DIR", cache_dir)
    os.environ.setdefault("MESA_GLSL_CACHE_DIR", cache_dir)
    base = find_dep_path_newest('osmesa-src', bin_path)
    if base is None:
        raise FileNotFoundError("No built osmesa-src dependency in " + bin_path)
    osmesa_path = path.join(base, "out", "mesa", "src", "gallium", "targets", "osmesa")
    os.environ["GALLIUM_DRIVER"] = "llvmpipe"
    print(osmesa_path)
    os.environ["LD_LIBRARY_PATH"] = osmesa_path


def main(args=None):
    args = sys.argv[1:] if args is None else args
    optimized = os.getenv("OPTIMIZED") not in ["0", "false"]
    prebuilt_target = os.getenv("WRENCH_HEADLESS_TARGET")
    target_folder = path.join(prebuilt_target or "../target", "release" if optimized else "debug")

    debugger = os.getenv("DEBUGGER")
    if debugger == "rr":
        dbg_cmd = ["rr", "record"]
    elif debugger in ["gdb", "rust-gdb", "cgdb"]:
        dbg_cmd = [debugger, "--args"]
    elif debugger:
        raise SystemExit("Unknown debugger: " + debugger)
    else:
        dbg_cmd = []

    if not prebuilt_target:
        build_cmd = ["cargo", "build"] + os.getenv("CARGOFLAGS", "").split()
        build_cmd += ["--verbose", "--features", "headless"]
        if optimized:
            build_cmd += ["--release"]
        subprocess.check_call(build_cmd)

    set_osmesa_env(target_folder)
    # TODO(gw): We have an occasional accuracy issue or bug (could be WR or OSMesa)
    #           where the output of a previous test that uses intermediate targets can
    #           cause 1.0 / 255.0 pixel differences in a subsequent test. For now, we
    #           run tests with no-scissor mode, which ensures a complete target clear
    #           between test runs. But we should investigate this further...
    cmd = dbg_cmd + [path.join(target_folder, "wrench"), "--no-scissor", "--headless"] + args
    print("Running: `" + " ".join(cmd) + "`")
    subprocess.check_call(cmd, stderr=subprocess.STDOUT)


if __name__ == "__main__":
    main()
