# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL was not distributed with this
# file, You can obtain one at http://mozilla.org/MPL/2.0/.

import importlib
import json
import os
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path
from types import SimpleNamespace
from unittest import mock

from gtest import suites
from mach.logging import LoggingManager
from mozlog.structuredlog import StructuredLogger

USER_DIRS = ("XDG_CONFIG_HOME", "XDG_DATA_HOME", "XDG_CACHE_HOME")


class TestGTestLaunch(unittest.TestCase):
    def assert_isolated(self, env):
        roots = [Path(env[key]) for key in USER_DIRS]
        self.assertEqual(len(set(roots)), 3)
        for root in roots:
            self.assertTrue(root.is_absolute() and root.is_dir())
            self.assertEqual(root.stat().st_mode & 0o077, 0)
        self.assertEqual(env["XDG_RUNTIME_DIR"], "/run/session")
        return roots

    def test_suite_listing_preserves_inputs_and_cleans_data(self):
        for returncode in (0, 3):
            with (
                self.subTest(returncode=returncode),
                tempfile.TemporaryDirectory() as tmp,
            ):
                record = Path(tmp) / "directories.json"
                script = (
                    "import json,os,pathlib,sys; "
                    f"pathlib.Path({str(record)!r}).write_text(json.dumps("
                    f"[os.environ[k] for k in {USER_DIRS!r}])); "
                    "print('First.\\n  Test\\nSecond.\\n  Test'); "
                    f"sys.exit({returncode})"
                )
                args = [sys.executable, "-c", script]
                original = args.copy()
                env = {"XDG_RUNTIME_DIR": "/run/session", "XDG_DATA_HOME": tmp}
                with mock.patch.dict(os.environ, env):
                    if returncode:
                        with self.assertRaises(subprocess.CalledProcessError):
                            suites.get_gtest_suites(args, tmp, env)
                    else:
                        self.assertEqual(
                            suites.get_gtest_suites(args, tmp, env), ["First", "Second"]
                        )
                self.assertEqual(args, original)
                self.assertEqual(env["XDG_DATA_HOME"], tmp)
                roots = [Path(path) for path in json.loads(record.read_text())]
                self.assertEqual(len(set(roots)), 3)
                self.assertTrue(all(not root.exists() for root in roots))

    def test_archive_processes_have_independent_data(self):
        with mock.patch.dict(sys.modules, {"suites": suites}):
            harness = importlib.import_module("gtest.rungtests")
        for combined in (True, False):
            with self.subTest(combined=combined), tempfile.TemporaryDirectory() as tmp:
                roots = []

                def run(*args, **kwargs):
                    current = self.assert_isolated(kwargs["env"])
                    self.assertTrue(all(not root.exists() for root in roots))
                    roots.extend(current)
                    return SimpleNamespace(returncode=0)

                tester = harness.GTests()
                with (
                    mock.patch.object(harness, "log"),
                    mock.patch.object(tester, "build_environment", return_value={
                        "XDG_RUNTIME_DIR": "/run/session",
                    }),
                    mock.patch.object(tester, "gtest_timeout_value", return_value=10),
                    mock.patch.object(
                        harness, "get_gtest_suites", return_value=["A", "B"]
                    ),
                    mock.patch.object(
                        harness.mozprocess, "run_and_wait", side_effect=run
                    ) as launch,
                    mock.patch.object(
                        harness.mozcrash, "check_for_crashes", return_value=False
                    ),
                ):
                    self.assertTrue(
                        tester.run_gtest("firefox", tmp, tmp, combine_suites=combined)
                    )
                self.assertEqual(launch.call_count, 1 if combined else 2)
                self.assertTrue(all(not root.exists() for root in roots))

    def test_archive_launch_failure_cleans_data(self):
        with mock.patch.dict(sys.modules, {"suites": suites}):
            harness = importlib.import_module("gtest.rungtests")
        roots = []

        def fail(*args, **kwargs):
            roots.extend(self.assert_isolated(kwargs["env"]))
            raise OSError("intentional launch failure")

        tester = harness.GTests()
        with (
            tempfile.TemporaryDirectory() as tmp,
            mock.patch.object(harness, "log"),
            mock.patch.object(tester, "build_environment", return_value={
                "XDG_RUNTIME_DIR": "/run/session",
            }),
            mock.patch.object(tester, "gtest_timeout_value", return_value=10),
            mock.patch.object(harness.mozprocess, "run_and_wait", side_effect=fail),
        ):
            with self.assertRaises(OSError):
                tester.run_gtest("firefox", tmp, tmp, combine_suites=True)
        self.assertTrue(roots and all(not root.exists() for root in roots))

    def command(self):
        from mach.registrar import Registrar

        with (
            mock.patch.dict(Registrar.categories),
            mock.patch.dict(Registrar.commands_by_category),
            mock.patch.dict(Registrar.command_handlers),
        ):
            for category in (
                "build", "post-build", "misc", "testing", "devenv", "build-dev"
            ):
                if category not in Registrar.categories:
                    Registrar.register_category(category, category, category)
            from mozbuild.mach_commands import gtest
        return gtest

    def invoke(self, context, **options):
        args = dict(
            shuffle=False, jobs=1, combine_suites=True, gtest_filter="*",
            list_tests=False, enable_webrender=False, enable_inc_origin_init=False,
            filter_set=None, list_filter_sets=False, debug=False, debugger=None,
            debugger_args=None,
        )
        args.update(options)
        command = self.command()
        StructuredLogger("gtest").reset_state()
        with mock.patch(
            "mozbuild.mach_commands.ResourceHandler", return_value=lambda data: None
        ):
            return command(context, **args)

    def context(self, directory):
        context = mock.MagicMock()
        context.topobjdir = directory
        context.substs = {"MOZ_WIDGET_TOOLKIT": "gtk"}
        context.get_binary_path.return_value = str(Path(directory) / "dist/bin/firefox")
        context._mach_context.commands.dispatch.return_value = 0
        context.log_manager = LoggingManager()
        return context

    def test_source_serial_modes_cleanup(self):
        for options in ({}, {"list_tests": True}, {"debug": True}):
            for failed in (False, True):
                with (
                    self.subTest(options=options, failed=failed),
                    tempfile.TemporaryDirectory() as tmp,
                ):
                    roots = []
                    context = self.context(tmp)

                    def run(**kwargs):
                        roots.extend(self.assert_isolated(kwargs["append_env"]))
                        if failed:
                            raise OSError("intentional launch failure")
                        return 3

                    context.run_process.side_effect = run
                    with (
                        mock.patch.dict(
                            os.environ, {"XDG_RUNTIME_DIR": "/run/session"}
                        ),
                        mock.patch(
                            "mozbuild.mach_commands.prepend_debugger_args",
                            side_effect=lambda args, *rest: args,
                        ),
                    ):
                        if failed:
                            with self.assertRaises(OSError):
                                self.invoke(context, **options)
                        else:
                            self.assertEqual(self.invoke(context, **options), 3)
                    self.assertTrue(roots and all(not root.exists() for root in roots))

    def test_source_parallel_shards_are_isolated(self):
        roots = []
        environments = []

        def process(*args, **kwargs):
            current = self.assert_isolated(kwargs["env"])
            self.assertTrue(all(root.exists() for root in roots))
            self.assertFalse(set(current) & set(roots))
            roots.extend(current)
            environments.append(kwargs["env"])
            proc = mock.Mock()
            proc.wait.return_value = 0
            return proc

        with (
            tempfile.TemporaryDirectory() as tmp,
            mock.patch.dict(os.environ, {"XDG_RUNTIME_DIR": "/run/session"}),
            mock.patch("mozprocess.ProcessHandlerMixin", side_effect=process),
        ):
            self.assertEqual(self.invoke(self.context(tmp), jobs=2), 0)
        self.assertEqual([env["GTEST_SHARD_INDEX"] for env in environments], ["0", "1"])
        self.assertTrue(roots and all(not root.exists() for root in roots))


if __name__ == "__main__":
    unittest.main()
