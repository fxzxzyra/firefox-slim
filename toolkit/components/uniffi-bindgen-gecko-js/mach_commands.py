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
        "cargo_path",
        "rustc_path",
        "library_path",
        "fixtures_library_path",
    ],
)


def build_uniffi_targets(command_context):
    objdir = command_context.topobjdir

    command_context.log(
        logging.WARNING,
        "uniffi-generate",
        {"objdir": objdir},
        "Using configured objdir: {objdir}",
    )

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
        cwd=command_context.topsrcdir,
    )

    config = ConfigEnvironment.from_config_status(mozpath.join(objdir, "config.status"))
    substs = config.substs
    rust_build_kind = get_rust_build_kind(substs)

    binary_path = mozpath.join(objdir, "dist", "host", "bin", "uniffi-bindgen-gecko-js")

    lib_prefix = substs["LIB_PREFIX"]
    lib_suffix = substs["LIB_SUFFIX"]
    library_path = mozpath.join(
        objdir,
        substs["RUST_TARGET"],
        rust_build_kind,
        f"{lib_prefix}gkrust_uniffi_components.{lib_suffix}",
    )
    fixtures_library_path = mozpath.join(
        objdir,
        substs["RUST_TARGET"],
        rust_build_kind,
        f"{lib_prefix}uniffi_bindgen_gecko_js_test_fixtures.{lib_suffix}",
    )

    return UniffiTargets(
        binary_path=binary_path,
        cargo_path=substs["CARGO"],
        rustc_path=substs["RUSTC"],
        library_path=library_path,
        fixtures_library_path=fixtures_library_path,
    )


def run_uniffi_bindgen(command_context, targets, args):
    env = dict(
        os.environ,
        CARGO=targets.cargo_path,
        RUSTC=targets.rustc_path,
        CARGO_HOME=mozpath.join(command_context.topobjdir, ".cargo"),
    )
    subprocess.check_call(
        [
            targets.binary_path,
            "--library-path",
            targets.library_path,
            "--fixtures-library-path",
            targets.fixtures_library_path,
        ]
        + args,
        cwd=command_context.topsrcdir,
        env=env,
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

    run_uniffi_bindgen(
        command_context,
        uniffi_targets,
        [
            "generate",
            "--js-dir",
            JS_DIR,
            "--fixture-js-dir",
            FIXTURE_JS_DIR,
            "--cpp-path",
            CPP_PATH,
            "--docs-path",
            DOCS_PATH,
        ],
    )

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

    run_uniffi_bindgen(command_context, uniffi_targets, ["pipeline"] + args)
    return 0
