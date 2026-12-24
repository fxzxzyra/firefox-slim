# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL was not distributed with this
# file, You can obtain one at http://mozilla.org/MPL/2.0/.

import importlib.util
import os
import subprocess
import unittest
from pathlib import Path
from types import SimpleNamespace
from unittest import mock

ROOT = Path(__file__).resolve().parents[4]
spec = importlib.util.spec_from_file_location(
    "mozbuild_test_uniffi_commands",
    ROOT / "toolkit/components/uniffi-bindgen-gecko-js/mach_commands.py",
)
commands = importlib.util.module_from_spec(spec)


def command_decorator(*args, **kwargs):
    return lambda function: function


with mock.patch.multiple(
    "mach.decorators",
    Command=command_decorator,
    CommandArgument=command_decorator,
    SubCommand=command_decorator,
):
    spec.loader.exec_module(commands)


class TestUniffiCommands(unittest.TestCase):
    def setUp(self):
        self.context = SimpleNamespace(
            topsrcdir="/source/firefox",
            topobjdir="/build/firefox",
            log=mock.Mock(),
        )
        self.targets = SimpleNamespace(
            binary_path="/build/firefox/dist/host/bin/uniffi-bindgen-gecko-js",
            library_path="/build/firefox/libcomponents.a",
            fixtures_library_path="/build/firefox/libfixtures.a",
            cargo_path="/sdk/bin/cargo",
            rustc_path="/sdk/bin/rustc",
        )

    def test_targets_use_the_cargo_selected_by_the_completed_build(self):
        substs = {
            "CARGO": self.targets.cargo_path,
            "RUSTC": self.targets.rustc_path,
            "LIB_PREFIX": "lib",
            "LIB_SUFFIX": "a",
            "RUST_TARGET": "x86_64-unknown-linux-gnu",
        }
        with mock.patch.object(commands.subprocess, "check_call"), mock.patch.object(
            commands.ConfigEnvironment,
            "from_config_status",
            return_value=SimpleNamespace(substs=substs),
        ):
            targets = commands.build_uniffi_targets(self.context)
        self.assertEqual(targets.cargo_path, self.targets.cargo_path)
        self.assertEqual(targets.rustc_path, self.targets.rustc_path)
        self.assertEqual(
            targets.library_path,
            "/build/firefox/x86_64-unknown-linux-gnu/release/libgkrust_uniffi_components.a",
        )
        self.assertEqual(
            targets.fixtures_library_path,
            "/build/firefox/x86_64-unknown-linux-gnu/release/libuniffi_bindgen_gecko_js_test_fixtures.a",
        )

    def test_both_commands_use_the_configured_cargo_sources(self):
        for name in ("generate", "pipeline"):
            with self.subTest(command=name), mock.patch.object(
                commands, "build_uniffi_targets", return_value=self.targets
            ), mock.patch.object(commands.subprocess, "check_call") as run, mock.patch.dict(
                os.environ,
                {"CARGO_HOME": "/caller/cache", "UNIFFI_TEST_VALUE": "retained"},
            ):
                if name == "generate":
                    commands.generate_command(self.context)
                else:
                    commands.pipeline_command(self.context, ["--pass", "last"])
                args, kwargs = run.call_args
                self.assertEqual(kwargs["cwd"], self.context.topsrcdir)
                self.assertEqual(kwargs["env"]["CARGO"], self.targets.cargo_path)
                self.assertEqual(kwargs["env"]["RUSTC"], self.targets.rustc_path)
                self.assertEqual(kwargs["env"]["CARGO_HOME"], "/build/firefox/.cargo")
                self.assertEqual(kwargs["env"]["UNIFFI_TEST_VALUE"], "retained")
                self.assertEqual(os.environ["CARGO_HOME"], "/caller/cache")
                self.assertEqual(args[0][0], self.targets.binary_path)
                self.assertIn(self.targets.library_path, args[0])
                self.assertIn(self.targets.fixtures_library_path, args[0])
                self.assertEqual(args[0][5], name)
                if name == "pipeline":
                    self.assertEqual(args[0][-2:], ["--pass", "last"])

    def test_generator_failures_are_reported_by_both_commands(self):
        for name in ("generate", "pipeline"):
            self.context.log.reset_mock()
            with self.subTest(command=name), mock.patch.object(
                commands, "build_uniffi_targets", return_value=self.targets
            ), mock.patch.object(
                commands.subprocess,
                "check_call",
                side_effect=subprocess.CalledProcessError(1, [self.targets.binary_path]),
            ):
                with self.assertRaises(subprocess.CalledProcessError):
                    if name == "generate":
                        commands.generate_command(self.context)
                    else:
                        commands.pipeline_command(self.context, [])
                self.context.log.assert_not_called()


if __name__ == "__main__":
    unittest.main()
