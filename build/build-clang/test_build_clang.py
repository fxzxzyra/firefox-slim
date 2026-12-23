# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL was not distributed with this
# file, You can obtain one at http://mozilla.org/MPL/2.0/.

import importlib.util
import os
import sys
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

import mozunit

spec = importlib.util.spec_from_file_location(
    "clang_builder", Path(__file__).with_name("build-clang.py")
)
clang_builder = importlib.util.module_from_spec(spec)
spec.loader.exec_module(clang_builder)


class TestBuildClang(unittest.TestCase):
    def test_native_and_cross_targets(self):
        cases = (
            ("x86_64", "x86_64", False),
            ("x86_64", "aarch64", True),
            ("aarch64", "x86_64", True),
            ("aarch64", "aarch64", False),
        )
        for host, target, expected in cases:
            with self.subTest(host=host, target=target):
                with patch.object(
                    clang_builder.platform, "system", return_value="Linux"
                ):
                    with patch.object(
                        clang_builder.platform, "machine", return_value=host
                    ):
                        self.assertEqual(
                            clang_builder.is_cross_compile(
                                target + "-unknown-linux-gnu"
                            ),
                            expected,
                        )

    def test_unknown_target(self):
        with self.assertRaises(KeyError):
            clang_builder.is_cross_compile("unsupported-target")

    def test_configured_absolute_tool(self):
        with patch.dict(os.environ, {"PATH": ""}):
            tool = clang_builder.get_tool({"python": sys.executable}, "python")
        self.assertTrue(os.path.samefile(tool, sys.executable))

    def test_tool_from_path(self):
        executable = Path(sys.executable)
        with patch.dict(os.environ, {"PATH": str(executable.parent)}):
            tool = clang_builder.get_tool({}, executable.name)
        self.assertTrue(os.path.samefile(tool, sys.executable))

    def test_missing_configured_tool(self):
        with tempfile.TemporaryDirectory() as directory:
            with self.assertRaises(ValueError):
                clang_builder.get_tool(
                    {"python": str(Path(directory) / "missing")}, "python"
                )

    def test_missing_path_tool(self):
        with patch.dict(os.environ, {"PATH": ""}):
            with self.assertRaises(ValueError):
                clang_builder.get_tool({}, "missing-clang-build-tool")

    def make_package(self, root):
        kept = (
            "bin/clang-format",
            "bin/clangd",
            "include/clang/api.h",
            "lib/libLLVM.so.22",
            "lib/libclang-cpp.so.22",
            "lib/clang/22/include/intrin.h",
            "share/clang/clang-tidy-diff.py",
        )
        removed = (
            "bin/llvm-as",
            "lib/libLLVM.a",
            "lib/clang/22/lib/runtime.a",
            "libexec/helper",
            "msbuild-bin/helper",
            "tools/helper",
            "x86_64-unknown-linux-gnu/lib/runtime.a",
            "share/cmake/config.cmake",
        )
        for name in kept + removed:
            path = root / name
            path.parent.mkdir(parents=True, exist_ok=True)
            path.write_text(name)
        return kept, removed

    def test_prune_preserves_headers_and_shared_libraries(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            kept, removed = self.make_package(root)
            clang_builder.prune_final_dir_for_clang_tidy(str(root))
            for name in kept:
                with self.subTest(kept=name):
                    self.assertEqual((root / name).read_text(), name)
            for name in removed:
                with self.subTest(removed=name):
                    self.assertFalse((root / name).exists())

    def test_unknown_package_entry_is_not_deleted(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            self.make_package(root)
            unknown = root / "unknown.txt"
            unknown.write_text("preserve")
            with self.assertRaises(Exception):
                clang_builder.prune_final_dir_for_clang_tidy(str(root))
            self.assertEqual(unknown.read_text(), "preserve")


if __name__ == "__main__":
    mozunit.main()
