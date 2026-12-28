# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL was not distributed with this
# file, You can obtain one at http://mozilla.org/MPL/2.0/.

import os
import sys
from argparse import Namespace

from mach.decorators import Command

here = os.path.abspath(os.path.dirname(__file__))
DEFAULT_MANIFESTS = {
    "reftest": "layout/reftests/reftest.list",
    "crashtest": "testing/crashtest/crashtests.list",
    "jstestbrowser": "js/src/tests/jstests.list",
}


def run_reftest(context, **kwargs):
    from mozlog.commandline import setup_logging

    if not kwargs.get("log"):
        kwargs["log"] = setup_logging("reftest", kwargs, {"mach": sys.stdout})

    args = Namespace(**kwargs)
    args.e10s = context.mozharness_config.get("e10s", args.e10s)

    if not args.suite:
        suite = kwargs.get("reftest_suite") or kwargs.get("test_suite")
        if suite == "jsreftest":
            suite = "jstestbrowser"
        args.suite = suite if suite in DEFAULT_MANIFESTS else "reftest"

    package = "jsreftest" if args.suite == "jstestbrowser" else "reftest"
    test_root = os.path.join(context.package_root, package, "tests")
    args.topsrcdir = args.topsrcdir or test_root
    if not args.tests:
        args.tests = [os.path.join(test_root, DEFAULT_MANIFESTS[args.suite])]
    else:
        args.tests = [context.normalize_test_path(test_root, path) for path in args.tests]
    if args.suite == "jstestbrowser":
        prefs = os.path.join(test_root, "js/src/tests/user.js")
        if not any(os.path.abspath(path) == prefs for path in args.extraProfileFiles):
            args.extraProfileFiles = [*args.extraProfileFiles, prefs]

    if kwargs.get("allow_software_gl_layers"):
        os.environ["MOZ_LAYERS_ALLOW_SOFTWARE_GL"] = "1"

    from runreftest import run_test_harness

    args.app = args.app or context.firefox_bin
    if args.app and args.xrePath is None:
        args.xrePath = context.application_directories(args.app).runtime
    args.extraProfileFiles = [
        *args.extraProfileFiles,
        os.path.join(context.bin_dir, "plugins"),
    ]
    args.utilityPath = args.utilityPath or context.bin_dir
    args.sandboxReadWhitelist = [*args.sandboxReadWhitelist, context.mozharness_workdir]
    args.extraPrefs = [*args.extraPrefs, "layers.acceleration.force-enabled=true"]

    args.log.info("mach calling runreftest with args: " + str(args))

    return run_test_harness(parser, args)


def add_global_arguments(parser):
    parser.add_argument("--test-suite")
    parser.add_argument("--reftest-suite")
    parser.add_argument("--download-symbols")
    parser.add_argument("--allow-software-gl-layers", action="store_true")
    parser.add_argument("--no-run-tests", action="store_true")


def setup_argument_parser():
    import mozinfo
    import reftestcommandline

    global parser
    mozinfo.find_and_update_from_json(here)
    parser = reftestcommandline.ReftestArgumentsParser()
    add_global_arguments(parser)
    return parser


@Command(
    "reftest",
    category="testing",
    description="Run the reftest harness.",
    parser=setup_argument_parser,
)
def reftest(command_context, **kwargs):
    command_context._mach_context.activate_mozharness_venv()
    return run_reftest(command_context._mach_context, **kwargs)
