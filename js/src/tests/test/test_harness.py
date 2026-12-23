# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL was not distributed with this
# file, You can obtain one at http://mozilla.org/MPL/2.0/.

import os
import shlex
import signal
import sys
import tempfile
import unittest
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from lib.jittests import JitTest, OutputStatus, check_output
from lib.manifest import XULInfo
from lib.progressbar import NullProgressBar
from lib.results import NullTestOutput, escape_cmdline
from lib.tasks_unix import run_all_tests
from lib.tests import change_env, get_environment_overlay


class CommandTask:
    """A Python child process exercising the POSIX dispatcher, without a JS shell."""

    def __init__(self, program, *, enable=True, heavy=False):
        self.program = program
        self.enable = enable
        self.heavy = heavy
        self.selfhosted_xdr_mode = "off"

    def get_command(self, prefix, tempdir):
        return [sys.executable, "-c", self.program, tempdir, self.selfhosted_xdr_mode]


class TestDispatcher(unittest.TestCase):
    def run_tasks(self, tasks, **overrides):
        options = SimpleNamespace(
            worker_count=2,
            passthrough=False,
            timeout=5,
            show_cmd=False,
            run_skipped=False,
            use_xdr=False,
        )
        vars(options).update(overrides)
        with tempfile.TemporaryDirectory() as directory:
            return list(run_all_tests(tasks, [], directory, NullProgressBar(), options))

    def test_output_exit_and_reaping(self):
        task = CommandTask(
            "import os,sys; "
            "os.write(1, ('界'*30000).encode()); "
            "os.write(2, b'error'*20000); sys.exit(7)"
        )
        (result,) = self.run_tasks([task])
        self.assertEqual(result.out, "界" * 30000)
        self.assertEqual(result.err, "error" * 20000)
        self.assertEqual(result.rc, 7)
        self.assertFalse(result.timed_out)
        with self.assertRaises(ChildProcessError):
            os.waitpid(-1, os.WNOHANG)

    def test_timeout_and_signal(self):
        (result,) = self.run_tasks(
            [
                CommandTask(
                    "import resource,time; resource.setrlimit(resource.RLIMIT_CORE,(0,0)); time.sleep(30)"
                )
            ],
            timeout=0.2,
        )
        self.assertTrue(result.timed_out)
        self.assertEqual(result.rc, -signal.SIGABRT)
        (result,) = self.run_tasks([
            CommandTask("import os,signal; os.kill(os.getpid(),signal.SIGTERM)")
        ])
        self.assertFalse(result.timed_out)
        self.assertEqual(result.rc, -signal.SIGTERM)

    def test_skipped_and_xdr_order(self):
        skipped = CommandTask("raise RuntimeError('must not execute')", enable=False)
        encode = CommandTask(
            "import pathlib,sys; assert sys.argv[2]=='encode'; "
            "pathlib.Path(sys.argv[1],'encoded').write_text('ready')"
        )
        decode = CommandTask(
            "import pathlib,sys; assert sys.argv[2]=='decode'; "
            "assert pathlib.Path(sys.argv[1],'encoded').read_text()=='ready'"
        )
        results = self.run_tasks([skipped, encode, decode], use_xdr=True)
        self.assertEqual(len(results), 3)
        self.assertIsInstance(results[0], NullTestOutput)
        self.assertTrue(all(r.rc == 0 for r in results[1:]))
        (result,) = self.run_tasks(
            [CommandTask("print('ran')", enable=False)], run_skipped=True
        )
        self.assertEqual(result.out, "ran\n")

    def test_parallel_light_and_exclusive_heavy_tasks(self):
        first = CommandTask(
            "import fcntl,pathlib,sys,time; "
            "root=pathlib.Path(sys.argv[1]); f=(root/'heavy').open('w'); "
            "fcntl.flock(f,fcntl.LOCK_EX|fcntl.LOCK_NB); "
            "(root/'started').touch(); "
            "\nwhile not (root/'light').exists(): time.sleep(0.01)\n",
            heavy=True,
        )
        second = CommandTask(
            "import fcntl,pathlib,sys; f=(pathlib.Path(sys.argv[1])/'heavy').open('w'); "
            "fcntl.flock(f,fcntl.LOCK_EX|fcntl.LOCK_NB)",
            heavy=True,
        )
        light = CommandTask(
            "import pathlib,sys,time; root=pathlib.Path(sys.argv[1]); "
            "\nwhile not (root/'started').exists(): time.sleep(0.01)\n"
            "(root/'light').touch()"
        )
        results = self.run_tasks([first, second, light])
        self.assertEqual(len(results), 3)
        self.assertTrue(all(r.rc == 0 and not r.timed_out for r in results))


class TestShellEnvironment(unittest.TestCase):
    def test_installed_and_build_environment(self):
        with patch.dict(os.environ, {"LD_LIBRARY_PATH": "/runtime/lib"}, clear=True):
            overlay = get_environment_overlay(None)
            self.assertNotIn("LD_LIBRARY_PATH", overlay)
            with change_env(overlay):
                self.assertEqual(os.environ["LD_LIBRARY_PATH"], "/runtime/lib")
            with patch.dict(
                os.environ, {"MOZ_DEVELOPER_OBJ_DIR": "/tmp/obj with spaces"}
            ):
                overlay = get_environment_overlay("IncrementalMultipleSlices")
                with change_env(overlay):
                    self.assertEqual(
                        os.environ["LD_LIBRARY_PATH"],
                        "/tmp/obj with spaces/dist/bin:/runtime/lib",
                    )
                    self.assertEqual(
                        os.environ["JS_GC_ZEAL"], "IncrementalMultipleSlices"
                    )
                self.assertEqual(os.environ["LD_LIBRARY_PATH"], "/runtime/lib")
                self.assertNotIn("JS_GC_ZEAL", os.environ)

    def test_explicit_build_metadata(self):
        with tempfile.TemporaryDirectory() as directory:
            config = Path(directory) / "config"
            config.mkdir()
            (config / "autoconf.mk").write_text(
                "TARGET_XPCOM_ABI = aarch64-gcc3\nOS_TARGET = Linux\nMOZ_DEBUG = 1\n"
            )
            with patch.dict(os.environ, {"MOZ_DEVELOPER_OBJ_DIR": directory}):
                info = XULInfo.create()
                self.assertEqual(
                    (info.abi, info.os, info.isdebug), ("aarch64-gcc3", "Linux", True)
                )
            with patch.dict(os.environ, {}, clear=True), self.assertRaises(SystemExit):
                XULInfo.create()

    def test_crash_status(self):
        test = JitTest(os.path.abspath("crash.js"))
        test.expect_crash = True
        options = SimpleNamespace(ignore_timeouts=set())
        for code in (-signal.SIGSEGV, 128 + signal.SIGSEGV):
            with self.subTest(code=code):
                self.assertEqual(
                    check_output("", "", code, False, test, options), OutputStatus.OK
                )
        for code in (0, 1, 138, -signal.SIGTERM, 3 + 2**31, 3 - 2**31):
            with self.subTest(code=code):
                self.assertEqual(
                    check_output("", "", code, False, test, options),
                    OutputStatus.FAILED,
                )
        self.assertEqual(
            check_output("", "Hit MOZ_CRASH", 1, False, test, options), OutputStatus.OK
        )
        self.assertEqual(
            check_output("", "", -signal.SIGSEGV, True, test, options),
            OutputStatus.FAILED,
        )

    def test_command_display_round_trip(self):
        command = ["/tmp/shell with spaces", "a'b", 'c"d', "e\\f", "$HOME", ""]
        self.assertEqual(shlex.split(escape_cmdline(command)), command)


if __name__ == "__main__":
    unittest.main()
