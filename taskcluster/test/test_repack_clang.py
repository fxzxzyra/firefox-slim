# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL was not distributed with this
# file, You can obtain one at http://mozilla.org/MPL/2.0/.

import os
import shutil
import subprocess
import tempfile
import unittest
from pathlib import Path

SCRIPT = Path(__file__).resolve().parents[1] / "scripts" / "misc" / "repack-clang.sh"


@unittest.skipUnless(
    all(shutil.which(tool) for tool in ("bash", "find", "cp")),
    "Clang repacking requires bash, find and cp",
)
class TestRepackClang(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.fetches = Path(self.temp.name)
        self.destination = self.fetches / "clang/lib/clang/22"
        (self.destination / "include").mkdir(parents=True)

    def write(self, relative, content):
        path = self.fetches / relative
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_bytes(content)

    def repack(self):
        return subprocess.run(
            ["bash", str(SCRIPT)],
            env={**os.environ, "MOZ_FETCHES_DIR": str(self.fetches), "UPLOAD_DIR": ""},
            capture_output=True,
            text=True,
            check=False,
        )

    def test_merge_runtime_archives(self):
        runtimes = {
            "compiler-rt-x86_64/lib/linux/libclang_rt.builtins-x86_64.a": b"x86_64",
            "compiler-rt-aarch64/lib/linux/libclang_rt.builtins-aarch64.a": b"aarch64",
            "compiler-rt-wasi/lib/wasi/libclang_rt.builtins-wasm32.a": b"wasm32",
        }
        for path, content in runtimes.items():
            self.write(path, content)
        self.write("clang/lib/clang/22/include/retained.h", b"header")

        result = self.repack()

        self.assertEqual(result.returncode, 0, result.stderr)
        actual = {
            str(path.relative_to(self.destination)): path.read_bytes()
            for path in self.destination.rglob("*")
            if path.is_file()
        }
        expected = {path.split("/", 1)[1]: value for path, value in runtimes.items()}
        expected["include/retained.h"] = b"header"
        self.assertEqual(actual, expected)

    @unittest.skipUnless(shutil.which("diff"), "Overlap checks require diff")
    def test_identical_overlap(self):
        self.write("compiler-rt-first/include/shared.h", b"same")
        self.write("compiler-rt-second/include/shared.h", b"same")

        result = self.repack()

        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertEqual((self.destination / "include/shared.h").read_bytes(), b"same")

    @unittest.skipUnless(shutil.which("diff"), "Overlap checks require diff")
    def test_conflicting_overlap_preserves_destination(self):
        self.write("clang/lib/clang/22/include/shared.h", b"original")
        self.write("compiler-rt-conflict/include/shared.h", b"different")

        result = self.repack()

        self.assertNotEqual(result.returncode, 0)
        self.assertEqual((self.destination / "include/shared.h").read_bytes(), b"original")


if __name__ == "__main__":
    unittest.main()
