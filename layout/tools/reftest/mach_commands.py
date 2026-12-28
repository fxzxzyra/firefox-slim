# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL was not distributed with this
# file, You can obtain one at http://mozilla.org/MPL/2.0/.

import os
import sys
from argparse import Namespace

from mach.decorators import Command
from mozbuild.base import MozbuildObject
from mozlog.commandline import setup_logging
from mozlog.handlers import ResourceHandler, StreamHandler

parser = None


class ReftestRunner(MozbuildObject):
    """Easily run reftests.

    This currently contains just the basics for running reftests. We may want
    to hook up result parsing, etc.
    """

    def __init__(self, *args, **kwargs):
        MozbuildObject.__init__(self, *args, **kwargs)

        # TODO Bug 794506 remove once mach integrates with virtualenv.
        build_path = os.path.join(self.topobjdir, "build")
        if build_path not in sys.path:
            sys.path.append(build_path)

    def run_desktop_test(self, **kwargs):
        """Runs a reftest, in desktop Firefox."""
        import runreftest
        from reftestcommandline import DEFAULT_MANIFESTS

        args = Namespace(**kwargs)
        test_root = self.topsrcdir
        if args.suite == "jstestbrowser":
            test_root = os.path.join(self.distdir, "test-stage", "jsreftest", "tests")
        manifest = os.path.join(test_root, DEFAULT_MANIFESTS[args.suite])
        if not args.tests:
            args.tests = [manifest]

        args.extraProfileFiles = [
            *args.extraProfileFiles,
            os.path.join(self.distdir, "plugins"),
        ]
        if args.suite == "jstestbrowser":
            args.extraProfileFiles.append(
                os.path.join(os.path.dirname(manifest), "user.js")
            )
        args.symbolsPath = args.symbolsPath or os.path.join(
            self.distdir, "crashreporter-symbols"
        )
        args.sandboxReadWhitelist = [
            *args.sandboxReadWhitelist,
            self.topsrcdir,
            self.topobjdir,
        ]

        self.log_manager.enable_unstructured()
        try:
            return runreftest.run_test_harness(parser, args)
        finally:
            self.log_manager.disable_unstructured()


def process_test_objects(kwargs):
    """|mach test| works by providing a test_objects argument, from
    which the test path must be extracted and converted into a normal
    reftest tests argument."""

    if "test_objects" in kwargs:
        kwargs["tests"] = [
            *(kwargs["tests"] or []),
            *(item["path"] for item in kwargs.pop("test_objects")),
        ]


def get_parser():
    import reftestcommandline

    global parser
    parser = reftestcommandline.ReftestArgumentsParser()
    return parser


@Command(
    "reftest",
    category="testing",
    description="Run reftests (layout and graphics correctness).",
    parser=get_parser,
)
def run_reftest(command_context, **kwargs):
    kwargs["suite"] = "reftest"
    return _run_reftest(command_context, **kwargs)


@Command(
    "jstestbrowser",
    category="testing",
    description="Run js/src/tests in the browser.",
    parser=get_parser,
)
def run_jstestbrowser(command_context, **kwargs):
    if command_context.substs.get("JS_DISABLE_SHELL"):
        raise Exception(
            "jstestbrowser requires --enable-js-shell be specified in mozconfig."
        )
    command_context._mach_context.commands.dispatch(
        "build", command_context._mach_context, what=["stage-jstests"]
    )
    kwargs["suite"] = "jstestbrowser"
    return _run_reftest(command_context, **kwargs)


@Command(
    "crashtest",
    category="testing",
    description="Run crashtests (Check if crashes on a page).",
    parser=get_parser,
)
def run_crashtest(command_context, **kwargs):
    kwargs["suite"] = "crashtest"
    return _run_reftest(command_context, **kwargs)


def _run_reftest(command_context, **kwargs):
    from output import ReftestFormatter

    kwargs["topsrcdir"] = command_context.topsrcdir
    process_test_objects(kwargs)

    created_logger = False
    if not kwargs.get("log"):
        level = command_context._mach_context.settings["test"]["level"]
        if os.environ.get("MOZ_REFTEST_VERBOSE"):
            level = "debug"
        format_args = {"level": level}
        log = setup_logging("mach-reftest", kwargs, {"tbpl": sys.stdout}, format_args)
        kwargs["log"] = log
        created_logger = True
        for handler in log.handlers:
            if isinstance(handler, StreamHandler):
                handler.formatter.inner = ReftestFormatter()
        log.add_handler(ResourceHandler(command_context))

    reftest = command_context._spawn(ReftestRunner)
    try:
        return reftest.run_desktop_test(**kwargs)
    finally:
        if created_logger:
            kwargs["log"].shutdown()
