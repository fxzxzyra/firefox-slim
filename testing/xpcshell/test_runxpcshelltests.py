# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL was not distributed with this
# file, You can obtain one at http://mozilla.org/MPL/2.0/.

import json
import os
import sys
import unittest
from subprocess import PIPE, STDOUT

from mozlog.structuredlog import StructuredLogger
from runxpcshelltests import XPCShellTestThread


class TestXPCShellProcessOutput(unittest.TestCase):
    def setUp(self):
        self.records = []
        self.log = StructuredLogger(self.id())
        self.log.add_handler(self.records.append)

    def read_output(self, output, exit_code=0, verbose=False):
        self.records.clear()
        thread = XPCShellTestThread(
            {"id": self.id()}, env={}, log=self.log, verbose=verbose
        )
        script = f"import sys; sys.stdout.write({output!r}); sys.exit({exit_code})"
        command = [sys.executable, "-c", script]
        thread.command = command
        process = thread.launchProcess(
            command, PIPE, STDOUT, os.environ.copy(), os.getcwd()
        )
        thread.proc_ident = process.pid
        try:
            thread.communicate(process)
            return thread, thread.getReturnCode(process)
        finally:
            if process.poll() is None:
                process.kill()
                process.wait()
            process.stdout.close()

    def test_structured_failure_output(self):
        for message, failed in [
            ({"action": "log", "level": "INFO", "message": "ready"}, False),
            ({"action": "log", "level": "ERROR", "message": "failed"}, True),
            ({"action": "test_status", "status": "FAIL", "expected": "PASS"}, True),
        ]:
            with self.subTest(message=message):
                thread, code = self.read_output(json.dumps(message) + "\n")
                self.assertEqual(code, 0)
                self.assertEqual(thread.has_failure_output, failed)
                self.assertEqual(len(thread.output_lines), 1)

    def test_child_completion(self):
        start = {"action": "log", "level": "INFO", "message": "CHILD-TEST-STARTED"}
        end = {"action": "log", "level": "INFO", "message": "CHILD-TEST-COMPLETED"}
        for messages, failed in [([start], True), ([start, end], False)]:
            with self.subTest(messages=messages):
                thread, _ = self.read_output("\n".join(map(json.dumps, messages)))
                self.assertTrue(thread.saw_proc_start)
                self.assertEqual(thread.has_failure_output, failed)

    def test_output_without_final_newline(self):
        thread, code = self.read_output("非 ASCII output")
        self.assertEqual(code, 0)
        self.assertFalse(thread.has_failure_output)
        self.assertEqual(len(thread.output_lines), 1)
        self.assertEqual(thread.output_lines[0][1], "非 ASCII output")

    def test_exit_status(self):
        for expected in [0, 3]:
            with self.subTest(expected=expected):
                _, code = self.read_output("", exit_code=expected)
                self.assertEqual(code, expected)

    def test_assertion_report_at_end_of_stream(self):
        self.read_output(
            "[123] Assertion failure: test, at sample.cpp:8\n"
            "#01: SampleFunction [sample.cpp:9]\n",
            verbose=True,
        )
        failures = [r for r in self.records if r["action"] == "assertion_failure"]
        self.assertEqual(len(failures), 1)
        self.assertEqual(failures[0]["kind"], "MOZ_ASSERT")
        self.assertEqual(failures[0]["file"], "sample.cpp")


if __name__ == "__main__":
    unittest.main()
