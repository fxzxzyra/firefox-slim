# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL was not distributed with this
# file, You can obtain one at http://mozilla.org/MPL/2.0/.

import os
import sys
from argparse import Namespace

import mozlog
from mach.decorators import Command
from xpcshellcommandline import parser_desktop


def run_xpcshell(context, **kwargs):
    args = Namespace(**kwargs)
    if not args.appPath or not args.xrePath:
        application = context.application_directories(
            args.app_binary or context.firefox_bin
        )
        args.appPath = args.appPath or application.resources
        args.xrePath = args.xrePath or application.runtime
    args.utility_path = args.utility_path or context.bin_dir
    args.testingModulesDir = args.testingModulesDir or context.module_dir

    if not args.xpcshell and not args.app_binary:
        args.xpcshell = os.path.join(context.bin_dir, "xpcshell")

    log = mozlog.commandline.setup_logging(
        "XPCShellTests", args, {"mach": sys.stdout}, {"verbose": True}
    )

    if args.testPaths:
        test_root = os.path.join(context.package_root, "xpcshell", "tests")
        args.testPaths = [
            context.normalize_test_path(test_root, path) for path in args.testPaths
        ]

    import runxpcshelltests

    xpcshell = runxpcshelltests.XPCShellTests(log=log)
    return runxpcshelltests.exit_code(xpcshell.runTests(args))


@Command(
    "xpcshell-test",
    category="testing",
    description="Run the xpcshell harness.",
    parser=parser_desktop,
)
def xpcshell(command_context, **kwargs):
    command_context._mach_context.activate_mozharness_venv()
    return run_xpcshell(command_context._mach_context, **kwargs)
