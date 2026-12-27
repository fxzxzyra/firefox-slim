# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL was not distributed with this
# file, You can obtain one at http://mozilla.org/MPL/2.0/.

import argparse
import functools
import logging
import os
import sys

from mach.decorators import Command, CommandArgument
from mozbuild.base import (
    MachCommandConditions as conditions,
    BinaryNotFoundException,
)

SUPPORTED_APPS = ["firefox", "android", "thunderbird"]


def create_parser_tests():
    from marionette_harness.runtests import MarionetteArguments
    from mozlog.structured import commandline

    parser = MarionetteArguments()
    commandline.add_logging_group(parser)
    return parser


def run_marionette(
    tests, binary=None, topsrcdir=None, allow_nonlocal_connections=False, **kwargs
):
    from mozlog.structured import commandline

    from marionette_harness.runtests import MarionetteTestRunner, MarionetteHarness

    parser = create_parser_tests()

    args = argparse.Namespace(tests=tests)

    args.binary = binary
    args.logger = kwargs.pop("log", None)

    for k, v in kwargs.items():
        setattr(args, k, v)

    parser.verify_usage(args)

    if getattr(args, "env", None) is None:
        args.env = os.environ.copy()
    # Causes Firefox to crash when using non-local connections.
    if not allow_nonlocal_connections:
        args.env["MOZ_DISABLE_NONLOCAL_CONNECTIONS"] = "1"

    if not args.logger:
        args.logger = commandline.setup_logging(
            "Marionette Unit Tests", args, {"mach": sys.stdout}
        )
    failed = MarionetteHarness(MarionetteTestRunner, args=vars(args)).run()
    if failed > 0:
        return 1
    else:
        return 0


@Command(
    "marionette-test",
    category="testing",
    description="Remote control protocol to Gecko, used for browser automation.",
    conditions=[functools.partial(conditions.is_buildapp_in, apps=SUPPORTED_APPS)],
    parser=create_parser_tests,
)
@CommandArgument(
    "--allow-nonlocal-connections",
    dest="allow_nonlocal_connections",
    action="store_true",
    default=False,
    help="Allow loading of websites from remote locations. Only use it for local testing!",
)
def marionette_test(command_context, tests, allow_nonlocal_connections=False, **kwargs):
    if "test_objects" in kwargs:
        tests = []
        for obj in kwargs["test_objects"]:
            tests.append(obj["path"])
        del kwargs["test_objects"]

    if not tests:
        if conditions.is_thunderbird(command_context):
            tests = [
                os.path.join(
                    command_context.topsrcdir,
                    "comm/testing/marionette/unit-tests.toml",
                )
            ]
        else:
            tests = [
                os.path.join(
                    command_context.topsrcdir,
                    "testing/marionette/harness/marionette_harness/tests/unit-tests.toml",
                )
            ]

    if not kwargs.get("binary") and (
        conditions.is_firefox(command_context)
        or conditions.is_thunderbird(command_context)
    ):
        try:
            kwargs["binary"] = command_context.get_binary_path("app")
        except BinaryNotFoundException as e:
            command_context.log(
                logging.ERROR,
                "marionette-test",
                {"error": str(e)},
                "ERROR: {error}",
            )
            command_context.log(
                logging.INFO, "marionette-test", {"help": e.help()}, "{help}"
            )
            return 1

    if kwargs.get("binary"):
        from mozrunner.utils import get_application_directories

        application = get_application_directories(
            kwargs["binary"],
            {
                "topobjdir": command_context.topobjdir,
                "app_libdir_from_bindir": command_context.substs[
                    "MOZ_APP_LIBDIR_FROM_BINDIR"
                ],
                "app_datadir_from_libdir": command_context.substs[
                    "MOZ_APP_DATADIR_FROM_LIBDIR"
                ],
                "app_libexec_from_libdir": command_context.substs[
                    "MOZ_APP_LIBEXEC_FROM_LIBDIR"
                ],
            },
        )
        env = os.environ.copy()
        env["LD_LIBRARY_PATH"] = os.pathsep.join(
            path
            for path in [application.runtime, env.get("LD_LIBRARY_PATH")]
            if path
        )
        if application.runtime == os.path.realpath(command_context.bindir):
            env["MOZ_DEVELOPER_OBJ_DIR"] = command_context.topobjdir
            env["MOZ_DEVELOPER_REPO_DIR"] = command_context.topsrcdir
        kwargs["env"] = env
    kwargs["utility_path"] = kwargs.get("utility_path") or command_context.bindir
    return run_marionette(
        tests,
        topsrcdir=command_context.topsrcdir,
        allow_nonlocal_connections=allow_nonlocal_connections,
        **kwargs,
    )
