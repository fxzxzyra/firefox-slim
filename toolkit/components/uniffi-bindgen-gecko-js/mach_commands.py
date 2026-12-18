# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL was not distributed with this
# file, You can obtain one at http://mozilla.org/MPL/2.0/.

import argparse
import logging
import os
import subprocess
import sys
from collections import namedtuple

import mozpack.path as mozpath
from mach.decorators import Command, CommandArgument, SubCommand
from mozbuild.backend.configenvironment import ConfigEnvironment
from mozbuild.util import get_rust_build_kind

CPP_PATH = "toolkit/components/uniffi-js/GeneratedScaffolding.cpp"
JS_DIR = "toolkit/components/uniffi-bindgen-gecko-js/components/generated"
FIXTURE_JS_DIR = "toolkit/components/uniffi-bindgen-gecko-js/tests/generated"
DOCS_PATH = "docs/rust-components/api/js/"


UniffiTargets = namedtuple(
    "UniffiTargets",
    [
        "binary_path",
        "library_path",
        "fixtures_library_path",
    ],
)


def _uniffi_objdir(topsrcdir):
    return mozpath.join(topsrcdir, "obj-uniffi-generate")


def build_uniffi_targets(command_context):
    # Use a dedicated objdir so we can run this without the user having to change their mozconfig.
    uniffi_objdir = _uniffi_objdir(command_context.topsrcdir)

    command_context.log(
        logging.WARNING,
        "uniffi-generate",
        {"objdir": uniffi_objdir},
        "Using dedicated uniffi objdir: {objdir}",
    )

    env = os.environ.copy()
    env["MOZCONFIG"] = mozpath.join(
        command_context.topsrcdir,
        "toolkit/components/uniffi-bindgen-gecko-js/uniffi-mozconfig",
    )
    env["MOZ_OBJDIR"] = uniffi_objdir
    mach_path = mozpath.join(command_context.topsrcdir, "mach")

    subprocess.check_call(
        [
            sys.executable,
            mach_path,
            "build",
            "--no-completion-messages",
            "rust-prereqs",
            "uniffi-target",
        ],
        env=env,
        cwd=command_context.topsrcdir,
    )

    config = ConfigEnvironment.from_config_status(
        mozpath.join(uniffi_objdir, "config.status")
    )
    substs = config.substs
    rust_build_kind = get_rust_build_kind(substs)

    binary_path = mozpath.join(
        uniffi_objdir, "dist", "host", "bin", "uniffi-bindgen-gecko-js"
    )

    # Like "$uniffi_objdir/aarch64-apple-darwin/debug/libgkrust_uniffi_components.a".
    lib_prefix = substs["LIB_PREFIX"]
    lib_suffix = substs["LIB_SUFFIX"]
    library_path = mozpath.join(
        uniffi_objdir,
        substs["RUST_TARGET"],
        rust_build_kind,
        f"{lib_prefix}gkrust_uniffi_components.{lib_suffix}",
    )
    fixtures_library_path = mozpath.join(
        uniffi_objdir,
        substs["RUST_TARGET"],
        rust_build_kind,
        f"{lib_prefix}uniffi_bindgen_gecko_js_test_fixtures.{lib_suffix}",
    )

    return UniffiTargets(
        binary_path=binary_path,
        library_path=library_path,
        fixtures_library_path=fixtures_library_path,
    )


@Command(
    "uniffi",
    category="devenv",
    description="Generate JS bindings using uniffi-bindgen-gecko-js",
)
def uniffi(command_context, *runargs, **lintargs):
    """Run uniffi."""
    command_context._sub_mach(["help", "uniffi"])
    return 1


@SubCommand(
    "uniffi",
    "generate",
    description="Generate/regenerate bindings",
)
def generate_command(command_context):
    uniffi_targets = build_uniffi_targets(command_context)

    cmdline = [
        uniffi_targets.binary_path,
        "--library-path",
        uniffi_targets.library_path,
        "--fixtures-library-path",
        uniffi_targets.fixtures_library_path,
        "generate",
        "--js-dir",
        JS_DIR,
        "--fixture-js-dir",
        FIXTURE_JS_DIR,
        "--cpp-path",
        CPP_PATH,
        "--docs-path",
        DOCS_PATH,
    ]
    subprocess.check_call(cmdline, cwd=command_context.topsrcdir)

    command_context.log(
        logging.INFO,
        "uniffi-generate",
        {},
        "UniFFI bindings generated successfully.",
    )

    return 0


@SubCommand(
    "uniffi",
    "pipeline",
    description="Inspect UniFFI bindings pipeline",
)
@CommandArgument("args", nargs=argparse.REMAINDER)
def pipeline_command(command_context, args):
    uniffi_targets = build_uniffi_targets(command_context)

    cmdline = [
        uniffi_targets.binary_path,
        "--library-path",
        uniffi_targets.library_path,
        "--fixtures-library-path",
        uniffi_targets.fixtures_library_path,
        "pipeline",
    ] + args
    subprocess.check_call(cmdline, cwd=command_context.topsrcdir)
    return 0
