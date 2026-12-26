# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL was not distributed with this
# file, You can obtain one at http://mozilla.org/MPL/2.0/.

import importlib.util
import io
import tarfile
import tempfile
import unittest
from pathlib import Path
from types import SimpleNamespace
from unittest import mock

from mach.registrar import Registrar

if "testing" not in Registrar.categories:
    Registrar.register_category("testing", "Testing", "Testing commands")

module_path = Path(__file__).resolve().parents[1] / "webcompat" / "mach_commands.py"
spec = importlib.util.spec_from_file_location("webcompat_commands", module_path)
commands = importlib.util.module_from_spec(spec)
spec.loader.exec_module(commands)


class TestWebcompatDriver(unittest.TestCase):
    def setUp(self):
        self.runner = object.__new__(commands.InterventionTest)
        self.logger = mock.Mock()

    def test_linux_driver_architectures(self):
        for architecture, expected in [
            ("x86_64", "linux64"),
            ("i686", "linux32"),
            ("aarch64", "linux-aarch64"),
            ("arm64", "linux-aarch64"),
        ]:
            with self.subTest(architecture=architecture):
                with mock.patch.object(
                    commands.platform, "machine", return_value=architecture
                ):
                    self.assertEqual(
                        self.runner.platform_string_geckodriver(), expected
                    )

    def test_install_selected_driver(self):
        payload = b"test driver contents"
        archive = io.BytesIO()
        with tarfile.open(fileobj=archive, mode="w:gz") as output:
            entry = tarfile.TarInfo("geckodriver")
            entry.size = len(payload)
            entry.mode = 0o755
            output.addfile(entry, io.BytesIO(payload))

        linux_url = "https://example.invalid/linux-driver.tar.gz"
        release = {
            "assets": [
                {"name": "geckodriver-win64.zip", "browser_download_url": "unused"},
                {
                    "name": "geckodriver-linux64.tar.gz",
                    "browser_download_url": linux_url,
                },
            ]
        }
        responses = [
            SimpleNamespace(json=lambda: release),
            SimpleNamespace(content=archive.getvalue()),
        ]
        with tempfile.TemporaryDirectory() as destination:
            with mock.patch.object(commands, "get", side_effect=responses) as get:
                with mock.patch.object(
                    commands.platform, "machine", return_value="x86_64"
                ):
                    result = self.runner.install_geckodriver(self.logger, destination)
            self.assertEqual(Path(result), Path(destination) / "geckodriver")
            self.assertEqual(Path(result).read_bytes(), payload)
            self.assertEqual(Path(result).stat().st_mode & 0o777, 0o755)
        self.assertEqual(get.call_args_list[-1], mock.call(linux_url))
        self.assertEqual(get.call_count, 2)

    def test_missing_driver_asset(self):
        release = {"assets": [{"name": "geckodriver-win64.zip"}]}
        with mock.patch.object(
            commands, "get", return_value=SimpleNamespace(json=lambda: release)
        ) as get:
            with mock.patch.object(
                commands.platform, "machine", return_value="aarch64"
            ):
                with tempfile.TemporaryDirectory() as destination:
                    with self.assertRaises(ValueError):
                        self.runner.install_geckodriver(self.logger, destination)
                    self.assertEqual(list(Path(destination).iterdir()), [])
        self.assertEqual(get.call_count, 1)


if __name__ == "__main__":
    import mozunit

    mozunit.main()
