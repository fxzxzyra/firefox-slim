# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL was not distributed with this
# file, You can obtain one at http://mozilla.org/MPL/2.0/.

from marionette_harness import MarionetteTestCase

class TestSidebarButtonRemoval(MarionetteTestCase):
    def setUp(self):
        super().setUp()
        self.marionette.set_context("chrome")

    def tearDown(self):
        try:
            # Make sure subsequent tests get a clean profile
            self.marionette.restart(in_app=False, clean=True)
        finally:
            super().tearDown()

    def get_sidebar_cui_area(self):
        area = self.marionette.execute_script(
            """
            const window = BrowserWindowTracker.getTopWindow();
            return window.CustomizableUI.getPlacementOfWidget("sidebar-button")?.area;
            """
        )
        return area

    def test_sidebar_button_is_placed_by_default(self):
        self.assertEqual(self.get_sidebar_cui_area(), "nav-bar")
        self.marionette.restart(in_app=True, clean=False)
        self.marionette.set_context("chrome")
        self.assertEqual(self.get_sidebar_cui_area(), "nav-bar")

    def test_removed_sidebar_button_stays_removed_after_restart(self):
        self.assertEqual(self.get_sidebar_cui_area(), "nav-bar")
        self.marionette.execute_script(
            """
            const window = BrowserWindowTracker.getTopWindow();
            window.CustomizableUI.removeWidgetFromArea("sidebar-button");
            """
        )
        self.assertIsNone(self.get_sidebar_cui_area())
        self.marionette.restart(in_app=True, clean=False)
        self.marionette.set_context("chrome")
        self.assertIsNone(self.get_sidebar_cui_area())
