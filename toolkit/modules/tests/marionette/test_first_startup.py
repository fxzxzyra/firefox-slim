# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL was not distributed with this
# file, You can obtain one at http://mozilla.org/MPL/2.0/.

from marionette_harness import MarionetteTestCase


class TestFirstStartup(MarionetteTestCase):
    def start_and_check(self, expected):
        self.marionette.start_session()
        with self.marionette.using_context("chrome"):
            state, expected_state = self.marionette.execute_script(
                """
                const { FirstStartup } = ChromeUtils.importESModule(
                  "resource://gre/modules/FirstStartup.sys.mjs"
                );
                return [FirstStartup.state, FirstStartup[arguments[0]]];
                """,
                script_args=[expected],
            )
        self.assertEqual(state, expected_state, f"Expected FirstStartup.{expected}")

    def test_first_startup_only_once_per_profile(self):
        self.marionette.quit()
        instance = self.marionette.instance
        instance.switch_profile()
        original_args = instance.app_args
        try:
            instance.app_args = [*original_args, "-first-startup"]
            self.start_and_check("SUCCESS")

            # Reuse the profile as written by the first launch.
            self.marionette.quit()
            self.start_and_check("NOT_STARTED")
        finally:
            instance.app_args = original_args
