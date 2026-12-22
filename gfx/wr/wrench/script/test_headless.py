# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL was not distributed with this
# file, You can obtain one at http://mozilla.org/MPL/2.0/.

import importlib.util
import os
import subprocess
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

spec = importlib.util.spec_from_file_location(
    "wrench_headless", Path(__file__).with_name("headless.py")
)
headless = importlib.util.module_from_spec(spec)
spec.loader.exec_module(headless)


class HeadlessLauncherTests(unittest.TestCase):
    def setUp(self):
        temporary = tempfile.TemporaryDirectory()
        self.addCleanup(temporary.cleanup)
        self.root = Path(temporary.name)
        self.target = self.root / "target"
        workdir = self.root / "wrench"
        workdir.mkdir()
        previous = os.getcwd()
        os.chdir(workdir)
        self.addCleanup(os.chdir, previous)
        self.addCleanup(patch.stopall)
        patch.dict(os.environ, {}, clear=True).start()
        self.run = patch.object(headless.subprocess, "check_call").start()

    def artifact(self, mode="release", name="built", timestamp=100):
        directory = self.target / mode / "build" / ("osmesa-src-" + name)
        (directory / "out").mkdir(parents=True)
        os.utime(directory, (timestamp, timestamp))
        return directory

    def test_prebuilt_directory_with_and_without_separator(self):
        self.artifact()
        for suffix in ["", os.sep]:
            with self.subTest(suffix=suffix):
                self.run.reset_mock()
                os.environ["WRENCH_HEADLESS_TARGET"] = str(self.target) + suffix
                headless.main(["reftest", "a file.yaml"])
                self.run.assert_called_once_with(
                    [
                        str(self.target / "release" / "wrench"),
                        "--no-scissor",
                        "--headless",
                        "reftest",
                        "a file.yaml",
                    ],
                    stderr=subprocess.STDOUT,
                )

    def test_release_and_debug_build_arguments(self):
        for mode, optimized in [("release", "1"), ("debug", "false")]:
            with self.subTest(mode=mode):
                self.artifact(mode)
                self.run.reset_mock()
                os.environ["OPTIMIZED"] = optimized
                os.environ["CARGOFLAGS"] = "--jobs  2"
                headless.main(["rawtest"])
                build = [
                    "cargo",
                    "build",
                    "--jobs",
                    "2",
                    "--verbose",
                    "--features",
                    "headless",
                ]
                if mode == "release":
                    build.append("--release")
                self.assertEqual(self.run.call_args_list[0].args[0], build)
                self.assertEqual(
                    self.run.call_args_list[1].args[0],
                    [
                        f"../target/{mode}/wrench",
                        "--no-scissor",
                        "--headless",
                        "rawtest",
                    ],
                )
                self.assertEqual(self.run.call_count, 2)

    def test_failed_build_does_not_launch_wrench(self):
        self.run.side_effect = subprocess.CalledProcessError(2, ["cargo", "build"])
        with self.assertRaises(subprocess.CalledProcessError):
            headless.main(["reftest"])
        self.assertEqual(self.run.call_count, 1)
        self.assertEqual(self.run.call_args.args[0][:2], ["cargo", "build"])

    def test_debugger_prefix(self):
        self.artifact()
        os.environ["WRENCH_HEADLESS_TARGET"] = str(self.target)
        for debugger, prefix in [
            ("rr", ["rr", "record"]),
            ("gdb", ["gdb", "--args"]),
            ("rust-gdb", ["rust-gdb", "--args"]),
            ("cgdb", ["cgdb", "--args"]),
        ]:
            with self.subTest(debugger=debugger):
                os.environ["DEBUGGER"] = debugger
                headless.main(["test_init"])
                self.assertEqual(
                    self.run.call_args.args[0],
                    prefix
                    + [
                        str(self.target / "release" / "wrench"),
                        "--no-scissor",
                        "--headless",
                        "test_init",
                    ],
                )

    def test_unknown_debugger_rejected_before_build(self):
        os.environ["DEBUGGER"] = "unavailable-debugger"
        with self.assertRaises(SystemExit):
            headless.main(["reftest"])
        self.run.assert_not_called()

    def test_cache_isolation_and_explicit_cache_settings(self):
        artifact = self.artifact()
        binary_dir = str(self.target / "release")
        headless.set_osmesa_env(binary_dir)
        cache = str(self.target / "release" / "mesa-shader-cache")
        self.assertEqual(os.environ["MESA_SHADER_CACHE_DIR"], cache)
        self.assertEqual(os.environ["MESA_GLSL_CACHE_DIR"], cache)
        self.assertEqual(
            os.environ["LD_LIBRARY_PATH"],
            str(artifact / "out/mesa/src/gallium/targets/osmesa"),
        )
        self.assertEqual(os.environ["GALLIUM_DRIVER"], "llvmpipe")
        os.environ["MESA_SHADER_CACHE_DIR"] = "/explicit/cache"
        os.environ["MESA_GLSL_CACHE_DIR"] = "/explicit/legacy-cache"
        headless.set_osmesa_env(binary_dir)
        self.assertEqual(os.environ["MESA_SHADER_CACHE_DIR"], "/explicit/cache")
        self.assertEqual(os.environ["MESA_GLSL_CACHE_DIR"], "/explicit/legacy-cache")

    def test_missing_artifacts_do_not_launch_wrench(self):
        os.environ["WRENCH_HEADLESS_TARGET"] = str(self.target)
        with self.assertRaises(FileNotFoundError):
            headless.main(["reftest"])
        self.run.assert_not_called()

    def test_newest_built_dependency_is_selected(self):
        self.artifact(name="older", timestamp=100)
        newest = self.artifact(name="newer", timestamp=200)
        incomplete = self.target / "release/build/osmesa-src-incomplete"
        incomplete.mkdir()
        os.utime(incomplete, (300, 300))
        self.assertEqual(
            headless.find_dep_path_newest("osmesa-src", str(self.target / "release")),
            str(newest),
        )


if __name__ == "__main__":
    unittest.main()
