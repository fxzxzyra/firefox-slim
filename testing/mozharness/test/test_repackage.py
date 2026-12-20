# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL was not distributed with this
# file, You can obtain one at http://mozilla.org/MPL/2.0/.

import sys
import unittest
from unittest.mock import Mock

import mozunit
from scripts.repackage import Repackage


class TestRepackage(unittest.TestCase):
    def setUp(self):
        self.script = Repackage.__new__(Repackage)
        self.script.config = {
            "package-name": "firefox",
            "deb-templates": "/source/deb templates",
            "deb-l10n-templates": "/source/langpack",
            "rpm-templates": "/source/rpm",
            "flatpak-templates": "/source/flatpak",
            "extensions-dir": "firefox/distribution/extensions",
        }
        self.script.query_abs_dirs = Mock(return_value={
            "abs_src_dir": "/source",
            "abs_input_dir": "/fetches",
            "abs_output_dir": "/outputs/fr",
        })
        self.script.mkdir_p = Mock()
        self.script.query_env = Mock(return_value={"LANG": "C.UTF-8"})
        self.script.run_command = Mock()

    def test_linux_package_command(self):
        self.script.config["repackage_config"] = [{
            "args": ["deb", "--templates", "{deb-templates}"],
            "inputs": {"input": "target.tar.xz"},
            "output": "target.deb",
        }]
        self.script.repackage()
        self.script.run_command.assert_called_once_with(
            command=[
                sys.executable,
                "mach",
                "--log-no-times",
                "repackage",
                "deb",
                "--templates",
                "/source/deb templates",
                "--input",
                "/fetches/target.tar.xz",
                "--output",
                "/outputs/fr/target.deb",
            ],
            cwd="/source",
            halt_on_failure=True,
            env={"LANG": "C.UTF-8"},
        )

    def test_failed_package_stops_following_commands(self):
        self.script.config["repackage_config"] = [
            {"args": ["rpm"], "inputs": {}, "output": "target.rpm"},
            {"args": ["flatpak"], "inputs": {}, "output": "target.flatpak.tar.xz"},
        ]
        self.script.run_command.side_effect = RuntimeError("package failed")
        with self.assertRaises(RuntimeError):
            self.script.repackage()
        self.script.run_command.assert_called_once()
        self.assertTrue(self.script.run_command.call_args.kwargs["halt_on_failure"])


if __name__ == "__main__":
    mozunit.main()
