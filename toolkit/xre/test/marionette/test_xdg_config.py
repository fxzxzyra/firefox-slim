# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL was not distributed with this
# file, You can obtain one at http://mozilla.org/MPL/2.0/.

import subprocess
import tempfile
from configparser import ConfigParser
from pathlib import Path

from marionette_driver.marionette import Marionette
from marionette_harness import MarionetteTestCase


class TestXdgConfig(MarionetteTestCase):
    def setUp(self):
        super().setUp()
        # Start without the harness profile so Firefox performs profile selection.
        self.command = [self.marionette.instance.binary, "--headless", "-marionette"]
        self.env = self.marionette.instance.runner.env.copy()
        self.marionette.quit(in_app=False)
        self.tmp = tempfile.TemporaryDirectory()
        self.home = Path(self.tmp.name)
        for key in ("FLATPAK_ID", "XDG_CONFIG_HOME", "XDG_DATA_HOME", "XDG_CACHE_HOME"):
            self.env.pop(key, None)
        self.env.update(HOME=self.tmp.name, MOZ_REMOTE_ALLOW_SYSTEM_ACCESS="1")

    def tearDown(self):
        try:
            self.tmp.cleanup()
        finally:
            super().tearDown()

    def start_and_get_paths(self):
        with subprocess.Popen(self.command, env=self.env) as process:
            try:
                client = Marionette(host="127.0.0.1", port=2828)
                client.start_session()
                with client.using_context(client.CONTEXT_CHROME):
                    paths = client.execute_script(
                        """
                        const keys = ["UAppCfg", "UAppData", "DefProfRt",
                                      "DefProfLRt", "ProfD", "ProfLD"];
                        return Object.fromEntries(keys.map(key =>
                          [key, Services.dirsvc.get(key, Ci.nsIFile).path]));
                        """
                    )
                client._request_in_app_shutdown()
                self.assertEqual(process.wait(timeout=60), 0)
            finally:
                if process.poll() is None:
                    process.kill()
        return {key: Path(value) for key, value in paths.items()}

    def check_profile(self, config=".config", data=".local/share", cache=".cache"):
        paths = self.start_and_get_paths()
        config_dir = self.home / config / "firefox"
        data_dir = self.home / data / "firefox"
        cache_dir = self.home / cache / "firefox"
        self.assertEqual(paths["UAppCfg"], config_dir)
        self.assertEqual(paths["UAppData"], data_dir)
        self.assertEqual(paths["DefProfRt"], data_dir / "profiles")
        self.assertEqual(paths["DefProfLRt"], cache_dir / "profiles")
        profile = paths["ProfD"]
        self.assertEqual(profile.parent, data_dir / "profiles")
        self.assertEqual(paths["ProfLD"], cache_dir / "profiles" / profile.name)

        profiles = ConfigParser(interpolation=None)
        with (config_dir / "profiles.ini").open(encoding="utf-8") as stream:
            profiles.read_file(stream)
        self.assertFalse((data_dir / "profiles.ini").exists())
        self.assertEqual(profiles["Profile0"]["IsRelative"], "1")
        self.assertEqual(
            profiles["Profile0"]["Path"], str(profile.relative_to(data_dir))
        )
        self.assertNotIn("Profile1", profiles)
        return profile

    def test_default_directories(self):
        self.check_profile()

    def test_absolute_directories(self):
        self.env.update(
            XDG_CONFIG_HOME=str(self.home / "config"),
            XDG_DATA_HOME=str(self.home / "data"),
            XDG_CACHE_HOME=str(self.home / "cache"),
        )
        self.check_profile(config="config", data="data", cache="cache")

    def test_relative_directories_are_ignored(self):
        for key in ("XDG_CONFIG_HOME", "XDG_DATA_HOME", "XDG_CACHE_HOME"):
            self.env[key] = "relative-path"
        self.check_profile()

    def test_existing_registry(self):
        self.env["XDG_CONFIG_HOME"] = str(self.home / ".config-test")
        profile = self.check_profile(config=".config-test")
        self.assertEqual(self.check_profile(config=".config-test"), profile)
