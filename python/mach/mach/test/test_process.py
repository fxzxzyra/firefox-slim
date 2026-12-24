# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL was not distributed with this
# file, You can obtain one at http://mozilla.org/MPL/2.0/.

import json
import os
import signal
import sys
import tempfile
import unittest
from pathlib import Path
from unittest import mock

from mach.mixin.process import LineHandlingEarlyReturn, ProcessExecutionMixin


class ProcessRunner(ProcessExecutionMixin):
    def __init__(self):
        self.lines = []

    def log(self, level, action, params, message):
        if "line" in params:
            self.lines.append(params["line"])


class TestProcessExecution(unittest.TestCase):
    def test_arguments_environment_and_streams(self):
        runner = ProcessRunner()
        output, errors = [], []
        values = ["a space", 'a"quote', "a\\backslash", "汉字π"]
        script = (
            "import json,os,sys; "
            "print(json.dumps([sys.argv[1:], os.environ['MACH_PROCESS_TEST'], "
            "os.environ['PYTHONUNBUFFERED']],ensure_ascii=False)); "
            "print('stderr π',file=sys.stderr)"
        )
        status = runner.run_process(
            [sys.executable, "-c", script, *values],
            append_env={"MACH_PROCESS_TEST": "value π"},
            line_handler=output.append,
            stderr_line_handler=errors.append,
        )
        self.assertEqual(status, 0)
        self.assertEqual(json.loads(output[0]), [values, "value π", "1"])
        self.assertEqual([line.rstrip() for line in errors], ["stderr π"])

    def test_explicit_environment(self):
        output = []
        script = (
            "import json,os; print(json.dumps(["
            "os.environ.get('MACH_PROCESS_PARENT'),"
            "os.environ.get('PYTHONUNBUFFERED'),"
            "os.environ.get('MACH_PROCESS_TEST')]))"
        )
        with mock.patch.dict(os.environ, {"MACH_PROCESS_PARENT": "parent"}):
            ProcessRunner().run_process(
                [sys.executable, "-c", script],
                explicit_env={"MACH_PROCESS_TEST": "child"},
                python_unbuffered=False,
                line_handler=output.append,
            )
        self.assertEqual(json.loads(output[0]), [None, None, "child"])

    def test_pass_thru_working_directory(self):
        with tempfile.TemporaryDirectory() as directory:
            target = Path(directory) / "result.json"
            ProcessRunner().run_process(
                [
                    sys.executable,
                    "-c",
                    "import json,os,pathlib; "
                    "pathlib.Path('result.json').write_text(json.dumps(os.getcwd()))",
                ],
                cwd=directory,
                pass_thru=True,
            )
            self.assertEqual(json.loads(target.read_text()), directory)

    def test_exit_status(self):
        runner = ProcessRunner()
        args = [sys.executable, "-c", "raise SystemExit(7)"]
        self.assertEqual(runner.run_process(args, ensure_exit_code=False), 7)
        self.assertEqual(runner.run_process(args, ensure_exit_code=7), 7)
        with self.assertRaisesRegex(Exception, "exit code 7"):
            runner.run_process(args)

    def test_line_handler_early_return(self):
        runner = ProcessRunner()

        def filter_line(line):
            if line.strip() == "filtered":
                raise LineHandlingEarlyReturn

        runner.run_process(
            [sys.executable, "-c", "print('filtered'); print('retained')"],
            log_name="test-output",
            line_handler=filter_line,
        )
        self.assertEqual(runner.lines, ["retained"])

    def test_interrupt_escalates(self):
        process = mock.Mock()
        process.wait.side_effect = KeyboardInterrupt
        process.kill.side_effect = [KeyboardInterrupt, -signal.SIGKILL]
        with mock.patch(
            "mach.mixin.process.ProcessHandlerMixin", return_value=process
        ):
            status = ProcessRunner().run_process(
                [sys.executable, "-c", "pass"], ensure_exit_code=False
            )
        self.assertEqual(status, -signal.SIGKILL)
        self.assertEqual(
            process.kill.call_args_list,
            [mock.call(sig=signal.SIGINT), mock.call(sig=signal.SIGKILL)],
        )

    def test_invalid_arguments(self):
        for args in (None, [], (sys.executable,)):
            with self.subTest(args=args), self.assertRaises(AssertionError):
                ProcessRunner().run_process(args)


if __name__ == "__main__":
    from mozunit import main

    main()
