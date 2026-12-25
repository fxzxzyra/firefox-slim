# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL was not distributed with this
# file, You can obtain one at http://mozilla.org/MPL/2.0/.

import tempfile
import unittest
from pathlib import Path
from types import SimpleNamespace
from unittest import mock

from mozperftest.test.xpcshell import XPCShell


class TestXPCShellPaths(unittest.TestCase):
    def check_paths(self, custom_binary, explicit_runtime):
        with tempfile.TemporaryDirectory() as temporary:
            root = Path(temporary)
            objdir = root / "obj"
            bindir = objdir / "dist" / "bin"
            bindir.mkdir(parents=True)
            (bindir / "http3server").touch()
            binary = (root / "custom" if custom_binary else bindir) / "xpcshell"
            binary.parent.mkdir(parents=True, exist_ok=True)
            binary.touch()
            (binary.parent / "modules").mkdir()
            (binary.parent.parent / "mozinfo.json").write_text("adjacent metadata")
            runtime = root / "runtime"
            runtime.mkdir()
            (runtime / "libxul.so").write_text("runtime fixture")
            test = root / "test.js"
            test.touch()
            (root / "xpcshell.toml").touch()
            arguments = {"cycles": 1}
            if custom_binary:
                arguments["xpcshell_binary"] = str(binary)
            if explicit_runtime:
                arguments["xre-path"] = str(runtime)
                arguments["mozinfo"] = str(root / "custom-mozinfo.json")
            env = mock.Mock()
            env.get_arg.side_effect = (
                lambda name, default, layer: arguments.get(name, default)
            )
            command = mock.MagicMock()
            command.topobjdir = str(objdir)
            command.topsrcdir = str(root)
            command.distdir = str(objdir / "dist")
            command.bindir = str(bindir)
            command.get_binary_path.return_value = str(binary)
            layer = XPCShell(env, command)
            metadata = SimpleNamespace(
                script={"filename": str(test)}, add_result=mock.Mock()
            )

            def run_tests(options):
                layer.log_raw({
                    "action": "log",
                    "message": "perfMetrics",
                    "extra": {"time": 1},
                })
                return True

            with mock.patch("runxpcshelltests.XPCShellTests", autospec=True) as harness:
                harness.return_value.runTests.side_effect = run_tests
                self.assertIs(layer.run(metadata), metadata)
                options = harness.return_value.runTests.call_args.args[0]

            self.assertEqual(options["xpcshell"], str(binary))
            self.assertEqual(
                options["testingModulesDir"], str(objdir / "_tests" / "modules")
            )
            self.assertEqual(options["utility_path"], str(bindir))
            self.assertEqual(options["http3server"], str(bindir / "http3server"))
            self.assertEqual(
                options["mozInfo"],
                arguments.get("mozinfo", str(objdir / "mozinfo.json")),
            )
            self.assertEqual(options.get("xrePath"), arguments.get("xre-path"))
            self.assertFalse((binary.parent / "libxul.so").exists())
            self.assertEqual((runtime / "libxul.so").read_text(), "runtime fixture")
            metadata.add_result.assert_called_once()

    def test_default_binary(self):
        self.check_paths(False, False)

    def test_custom_binary(self):
        self.check_paths(True, False)

    def test_explicit_runtime(self):
        self.check_paths(False, True)

    def test_custom_binary_and_runtime(self):
        self.check_paths(True, True)
