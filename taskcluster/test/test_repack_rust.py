# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL was not distributed with this
# file, You can obtain one at http://mozilla.org/MPL/2.0/.

import contextlib
import importlib.util
import io
import sys
import unittest
from pathlib import Path
from unittest.mock import patch

import mozunit
import toml

spec = importlib.util.spec_from_file_location(
    "rust_repacker", Path(__file__).resolve().parents[1] / "scripts/misc/repack_rust.py"
)
rust_repacker = importlib.util.module_from_spec(spec)
spec.loader.exec_module(rust_repacker)


class TestRustRepacker(unittest.TestCase):
    def args(self, *arguments):
        with patch.object(sys, "argv", ["repack_rust.py", *arguments]):
            return rust_repacker.args()

    def test_default_host_and_linux_alias(self):
        for arguments in [[], ["--host", "linux64"]]:
            with self.subTest(arguments=arguments):
                result = self.args("--channel", "1.95.0", *arguments)
                self.assertEqual(result.host, "x86_64-unknown-linux-gnu")
                self.assertEqual(result.cargo_channel, "1.95.0")

    def test_linux_hosts_and_wasi_target(self):
        for host in [
            "x86_64-unknown-linux-gnu",
            "aarch64-unknown-linux-gnu",
            "riscv64gc-unknown-linux-gnu",
        ]:
            with self.subTest(host=host):
                result = self.args(
                    "--channel",
                    "1.95.0",
                    "--host",
                    host,
                    "--target",
                    "wasm32-wasip1",
                    "--target",
                    "linux64",
                )
                self.assertEqual(result.host, host)
                self.assertEqual(
                    result.targets, ["wasm32-wasip1", "x86_64-unknown-linux-gnu"]
                )

    def test_reject_unsupported_host_and_target(self):
        cases = [
            ("--host", "x86_64-pc-windows-msvc"),
            ("--host", "aarch64-apple-darwin"),
            ("--host", "wasm32-wasip1"),
            ("--target", "i686-pc-windows-gnu"),
            ("--target", "aarch64-apple-darwin"),
        ]
        for option, target in cases:
            with self.subTest(option=option, target=target):
                with contextlib.redirect_stderr(io.StringIO()):
                    with self.assertRaises(SystemExit) as raised:
                        self.args("--channel", "1.95.0", option, target)
                self.assertEqual(raised.exception.code, 2)

    def test_source_config_targets_and_tools(self):
        for host in ["x86_64-unknown-linux-gnu", "aarch64-unknown-linux-gnu"]:
            for example, git_field in [
                ("ignore-git", "ignore-git"),
                ("", "omit-git-hash"),
            ]:
                with self.subTest(host=host, git_field=git_field):
                    targets = [host, "i686-unknown-linux-gnu", "wasm32-wasip1", host]
                    config = toml.loads(
                        rust_repacker.source_build_config(host, targets, example)
                    )
                    self.assertEqual(set(config["target"]), set(targets))
                    for compiler in config["target"].values():
                        self.assertEqual(
                            compiler,
                            {"cc": "clang", "cxx": "clang++", "linker": "clang"},
                        )
                    self.assertTrue(config["build"]["sanitizers"])
                    self.assertTrue(config["build"]["profiler"])
                    self.assertIn("rust-analyzer", config["build"]["tools"])
                    self.assertIn("cargo", config["build"]["tools"])
                    self.assertFalse(config["rust"][git_field])
                    self.assertFalse(config["llvm"]["download-ci-llvm"])
                    self.assertEqual(config["install"]["prefix"], "/")

    def test_missing_required_linux_analysis_fails(self):
        with patch.object(
            rust_repacker, "fetch_package", return_value={}
        ), patch.object(rust_repacker, "fetch_optional", return_value=None):
            with self.assertRaises(AssertionError):
                rust_repacker.fetch_std({}, ["x86_64-unknown-linux-gnu"])

    def test_optional_analysis_and_wasi_standard_library(self):
        targets = ["i686-unknown-linux-gnu", "wasm32-wasip1"]
        for analysis in [None, {"analysis": True}]:
            with self.subTest(analysis=analysis):
                with patch.object(
                    rust_repacker, "fetch_package", return_value={"std": True}
                ) as std:
                    with patch.object(
                        rust_repacker, "fetch_optional", return_value=analysis
                    ):
                        result = rust_repacker.fetch_std({}, targets)
                self.assertEqual([call.args[2] for call in std.call_args_list], targets)
                self.assertTrue(
                    all(call.args[1] == "rust-std" for call in std.call_args_list)
                )
                expected = [{"std": True}, {"std": True}]
                if analysis:
                    expected = [{"std": True}, analysis, {"std": True}, analysis]
                self.assertEqual(result, expected)

    def test_generic_channel_requires_explicit_opt_in(self):
        with self.assertRaises(ValueError):
            self.args("--channel", "nightly")
        self.assertEqual(
            self.args("--channel", "nightly", "--allow-generic-channel").channel,
            "nightly",
        )


if __name__ == "__main__":
    mozunit.main()
