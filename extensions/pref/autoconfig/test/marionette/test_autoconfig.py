# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL was not distributed with this
# file, You can obtain one at http://mozilla.org/MPL/2.0/.

import contextlib
import json
import os
import tempfile

from marionette_harness import MarionetteTestCase


class TestAutoConfig(MarionetteTestCase):
    def tearDown(self):
        self.marionette.quit(in_app=False, clean=True)

        super().tearDown()

    def pref_has_user_value(self, pref):
        with self.marionette.using_context("chrome"):
            return self.marionette.execute_script(
                """
                return Services.prefs.prefHasUserValue(arguments[0]);
                """,
                script_args=(pref,),
            )

    def pref_is_locked(self, pref):
        with self.marionette.using_context("chrome"):
            return self.marionette.execute_script(
                """
                return Services.prefs.prefIsLocked(arguments[0]);
                """,
                script_args=(pref,),
            )

    def test_autoconfig(self):
        with self.marionette.using_context("chrome"):
            directories = self.marionette.execute_script(
                """
                return {
                  config: Services.dirsvc.get("SysConfD", Ci.nsIFile).path,
                  preferences: Services.dirsvc.get("PrfDef", Ci.nsIFile).path,
                  configured: Services.prefs.getDefaultBranch("").getStringPref(
                    "general.config.filename", ""
                  ),
                };
                """
            )
        if directories["configured"]:
            self.skipTest("An administrator AutoConfig is already active")

        self.marionette.quit()

        cleanup = contextlib.ExitStack()
        self.addCleanup(cleanup.close)

        def ensure_directory(directory):
            missing = []
            while not os.path.exists(directory):
                missing.append(directory)
                directory = os.path.dirname(directory)
            for directory in reversed(missing):
                os.mkdir(directory)
                cleanup.callback(os.rmdir, directory)

        try:
            for directory in (directories["config"], directories["preferences"]):
                ensure_directory(directory)
            config_file = cleanup.enter_context(
                tempfile.NamedTemporaryFile(
                    prefix="autoconfig-test-", suffix=".cfg", dir=directories["config"]
                )
            )
            pref_file = cleanup.enter_context(
                tempfile.NamedTemporaryFile(
                    mode="w",
                    encoding="utf-8",
                    prefix="autoconfig-test-",
                    suffix=".js",
                    dir=directories["preferences"],
                )
            )
        except PermissionError:
            self.skipTest(
                "AutoConfig integration needs writable configuration directories"
            )

        test_dir = os.path.dirname(__file__)
        with open(os.path.join(test_dir, "autoconfig.cfg"), "rb") as source:
            config_file.write(source.read())
        config_file.flush()
        with open(os.path.join(test_dir, "autoconfig.js"), encoding="utf-8") as source:
            preferences = source.read().replace(
                '"autoconfig.cfg"', json.dumps(os.path.basename(config_file.name))
            )
        pref_file.write(preferences)
        pref_file.flush()

        self.marionette.start_session()

        with self.marionette.using_context("chrome"):
            self.assertTrue(
                self.pref_has_user_value("_autoconfig_.test.userpref"),
                "Pref should have user value",
            )

            self.assertEqual(
                self.marionette.get_pref("_autoconfig_.test.userpref"),
                "userpref",
                "User pref should be set",
            )

            self.assertEqual(
                self.marionette.get_pref("_autoconfig_.test.defaultpref", True),
                "defaultpref",
                "Default pref should be set",
            )

            self.assertTrue(
                self.pref_is_locked("_autoconfig_.test.lockpref"),
                "Pref should be locked",
            )

            self.assertEqual(
                self.marionette.get_pref("_autoconfig_.test.lockpref"),
                "lockpref",
                "Locked pref should be set",
            )

            self.assertFalse(
                self.pref_is_locked("_autoconfig_.test.unlockpref"),
                "Pref should be unlocked",
            )

            self.assertEqual(
                self.marionette.get_pref("_autoconfig_.test.unlockpref"),
                "unlockpref",
                "Unlocked pref should be set",
            )

            self.assertFalse(
                self.pref_has_user_value("_autoconfig_.test.clearpref"),
                "Pref should be cleared",
            )
