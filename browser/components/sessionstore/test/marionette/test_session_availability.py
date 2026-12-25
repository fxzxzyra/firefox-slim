# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL was not distributed with this
# file, You can obtain one at http://mozilla.org/MPL/2.0/.

import os
import sys

# add this directory to the path
sys.path.append(os.path.dirname(__file__))

from session_store_test_case import SessionStoreTestCase


def inline(title):
    return f"data:text/html;charset=utf-8,<html><head><title>{title}</title></head><body></body></html>"


def as_bool(value):
    # Glean has reported boolean event extras as strings in the past, so accept
    # either rather than depending on which.
    return value if isinstance(value, bool) else value == "true"


TEST_WINDOWS = set([
    (
        inline("Page 1"),
        inline("Page 2"),
    ),
])


class SessionAvailabilityTestCase(SessionStoreTestCase):
    """Restart the browser for real, then read back the telemetry that startup
    recorded about what it found to restore from."""

    def _quit_and_restore(self):
        self.marionette.quit()
        self.marionette.start_session()
        self.marionette.set_context("chrome")

    def _read_availability_telemetry(self):
        """Read the session_restore.startup_session_availability event that the
        startup we just completed recorded, and return its extra keys."""
        self.wait_for_fog()
        events = self.marionette.execute_script(
            """
            return Glean.sessionRestore.startupSessionAvailability.testGetValue();
            """
        )
        self.assertIsNotNone(
            events, "Session availability should be recorded on startup."
        )
        self.assertEqual(
            len(events), 1, "Session availability should be recorded once per startup."
        )
        return events[0]["extra"]


class TestSessionAvailableAndWanted(SessionAvailabilityTestCase):
    def setUp(self):
        # browser.startup.page has to be enforced through setUp: it is
        # re-applied on every restart, so setting it later doesn't survive.
        super().setUp(
            startup_page=3,
            include_private=False,
            restore_on_demand=False,
            test_windows=TEST_WINDOWS,
        )

    def test_previous_session_is_available(self):
        self._quit_and_restore()

        telemetry = self._read_availability_telemetry()
        self.assertEqual(
            telemetry["origin"],
            "clean",
            "A clean shutdown leaves a session in the clean file.",
        )
        self.assertEqual(telemetry["format"], "jsonlz4")
        self.assertEqual(telemetry["clean"], "present", "The clean file was found.")
        self.assertTrue(
            as_bool(telemetry["startup_page_is_resume"]),
            "The user asked for the previous session to be restored.",
        )


class TestOneOffResume(SessionAvailabilityTestCase):
    def setUp(self):
        super().setUp(
            startup_page=1,
            include_private=False,
            restore_on_demand=False,
            test_windows=TEST_WINDOWS,
        )

    def test_one_off_resume_is_recorded_before_it_is_cleared(self):
        # SessionStore clears resume_session_once once it considers the session
        # as good as resumed, so this only passes while the value reported is
        # the one snapshotted ahead of that.
        # A browser update will one-time override the "don't restore my
        # previous session" behavior via this pref
        self.marionette.set_prefs({
            "browser.sessionstore.resume_session_once": True,
        })

        self._quit_and_restore()

        telemetry = self._read_availability_telemetry()
        self.assertTrue(
            as_bool(telemetry["resume_session_once"]),
            "A pending one-off resume is recorded before SessionStore clears it.",
        )
        self.assertFalse(
            as_bool(telemetry["startup_page_is_resume"]),
            "The standing preference is reported separately from the one-off.",
        )
