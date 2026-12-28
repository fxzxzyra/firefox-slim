# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL was not distributed with this
# file, You can obtain one at http://mozilla.org/MPL/2.0/.

import json
import os
import sys
from argparse import Namespace

from mach.decorators import Command

here = os.path.abspath(os.path.dirname(__file__))
parser = None


def run_test(context, **kwargs):
    from mochitest_options import harness_flavor
    from mozlog.commandline import setup_logging
    from moztest.suites import TEST_SUITES

    if not kwargs.get("log"):
        kwargs["log"] = setup_logging("mochitest", kwargs, {"mach": sys.stdout})

    if kwargs.pop("allow_software_gl_layers", False):
        os.environ["MOZ_LAYERS_ALLOW_SOFTWARE_GL"] = "1"
    suite = kwargs.pop("mochitest_suite", None) or kwargs.pop("test_suite", None)
    kwargs.pop("no_run_tests", None)
    args = Namespace(**kwargs)
    args.e10s = context.mozharness_config.get("e10s", args.e10s)
    args.certPath = context.certs_dir

    suite = (suite or "").removesuffix("-coverage").removeprefix("mochitest-")
    defaults = TEST_SUITES.get(f"mochitest-{suite}", {}).get("kwargs", {})
    args.flavor = harness_flavor(args.flavor or defaults.get("flavor", "plain"))
    if args.subsuite is None:
        args.subsuite = defaults.get("subsuite")
    if args.subsuite == "default":
        args.subsuite = None
    if args.flavor in ("a11y", "chrome"):
        args.e10s = False

    if not args.test_paths:
        mh_test_paths = json.loads(os.environ.get("MOZHARNESS_TEST_PATHS", '""'))
        if mh_test_paths:
            args.log.info("Found MOZHARNESS_TEST_PATHS:")
            args.log.info(str(mh_test_paths))
            args.test_paths = []
            for k in mh_test_paths:
                args.test_paths.extend(mh_test_paths[k])
    if args.test_paths:
        install_subdir = "tests" if args.flavor == "plain" else args.flavor
        test_root = os.path.join(context.package_root, "mochitest", install_subdir)
        args.test_paths = [
            context.normalize_test_path(test_root, path) for path in args.test_paths
        ]

    args.app = args.app or context.firefox_bin
    if args.app:
        application = context.application_directories(args.app)
        if args.xrePath is None:
            args.xrePath = application.runtime
        args.appResourcesPath = application.resources
    args.utilityPath = args.utilityPath or context.bin_dir
    args.extraProfileFiles = [
        *args.extraProfileFiles,
        os.path.join(context.bin_dir, "plugins"),
    ]
    args.extraPrefs = [*args.extraPrefs, "webgl.force-enabled=true"]
    args.quiet = True
    args.useTestMediaDevices = True
    args.screenshotOnFail = True
    args.cleanupCrashes = True
    args.marionette_startup_timeout = args.marionette_startup_timeout or "180"
    args.sandboxReadWhitelist = [*args.sandboxReadWhitelist, context.mozharness_workdir]

    from runtests import run_test_harness

    args.log.info("mach calling runtests with args: " + str(args))
    return run_test_harness(parser, args)


def add_global_arguments(parser):
    parser.add_argument("--test-suite")
    parser.add_argument("--mochitest-suite")
    parser.add_argument("--download-symbols")
    parser.add_argument("--allow-software-gl-layers", action="store_true")
    parser.add_argument("--no-run-tests", action="store_true")


def setup_mochitest_argument_parser():
    import mozinfo

    mozinfo.find_and_update_from_json(here)

    from mochitest_options import MochitestArgumentParser

    global parser
    parser = MochitestArgumentParser()
    add_global_arguments(parser)
    return parser


@Command(
    "mochitest",
    category="testing",
    description="Run the mochitest harness.",
    parser=setup_mochitest_argument_parser,
)
def mochitest(command_context, **kwargs):
    command_context._mach_context.activate_mozharness_venv()
    return run_test(command_context._mach_context, **kwargs)
