# Any copyright is dedicated to the Public Domain.
# http://creativecommons.org/publicdomain/zero/1.0/

import os
import platform
import shlex
import shutil
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path


class TestAutospider(unittest.TestCase):
    def setUp(self):
        temporary = tempfile.TemporaryDirectory(prefix="autospider-test-")
        self.addCleanup(temporary.cleanup)
        self.root = Path(temporary.name)
        self.source = self.root / "source"
        automation = self.source / "js/src/devtools/automation"
        (automation / "variants").mkdir(parents=True)
        original = Path(__file__).parent
        for name in ("autospider.py", "variants/plain"):
            shutil.copyfile(original / name, automation / name)
        self.script = automation / "autospider.py"
        self.environment = os.environ.copy()
        for name in ("AUTOMATION", "MOZ_UPLOAD_DIR", "OBJDIR", "MOZ_FETCHES_DIR"):
            self.environment.pop(name, None)
        self.environment["MOZBUILD_STATE_PATH"] = str(self.root / "state")
        self.environment["MOZ_FETCHES_DIR"] = str(self.root / "fetches")

    def run_autospider(self, objdir, *arguments):
        return subprocess.run(
            [
                sys.executable,
                str(self.script),
                "--objdir",
                str(objdir),
                *arguments,
                "plain",
            ],
            cwd=self.root,
            env=self.environment,
            check=False,
            capture_output=True,
            text=True,
            timeout=30,
        )

    def configuration(self):
        lines = (self.source / "mozconfig.autospider").read_text().splitlines()
        return [shlex.split(line) for line in lines]

    def test_configuration_preserves_object_directory(self):
        objdir = self.root / "object directory\\with-backslash"
        result = self.run_autospider(objdir, "--nobuild", "--skip-tests=all")
        self.assertEqual(result.returncode, 0, result.stderr)
        configuration = self.configuration()
        self.assertIn(["mk_add_options", "MOZ_OBJDIR=" + str(objdir)], configuration)
        options = next(
            line[1:]
            for line in configuration
            if line[0] == "ac_add_options" and "--enable-project=js" not in line
        )
        self.assertIn("--prefix=" + str(objdir / "dist"), options)

    def test_linux_configuration_without_building(self):
        self.environment["AUTOMATION"] = "1"
        for target in ("linux", "linux64"):
            with self.subTest(target=target):
                objdir = self.root / target
                result = self.run_autospider(
                    objdir, "--nobuild", "--skip-tests=all", "--platform", target
                )
                self.assertEqual(result.returncode, 0, result.stderr)
                options = next(
                    line[1:]
                    for line in self.configuration()
                    if line[0] == "ac_add_options" and "--enable-project=js" not in line
                )
                self.assertIn("--enable-stdcxx-compat", options)
                if target == "linux" and not platform.machine().startswith("arm"):
                    self.assertIn("--target=i686-pc-linux", options)
                if target == "linux64":
                    self.assertNotIn("--target=i686-pc-linux", options)

    def test_existing_unmarked_directory_is_preserved(self):
        objdir = self.root / "existing"
        objdir.mkdir()
        valuable = objdir / "valuable-data"
        valuable.write_bytes(b"keep")
        result = self.run_autospider(objdir, "--skip-tests=all")
        self.assertNotEqual(result.returncode, 0)
        self.assertEqual(valuable.read_bytes(), b"keep")
        self.assertFalse((self.source / "mozconfig.autospider").exists())


if __name__ == "__main__":
    unittest.main()
