import os
import sys

sys.path.append(os.path.dirname(__file__))

from xdg_config_home_test_case import XdgConfigHomeTestCase


class TestXdgConfigHomeNewEnvInvalid(XdgConfigHomeTestCase):
    def setUp(self):
        assert "XDG_CONFIG_HOME" not in self._env.keys()
        self._env.update({
            key: "relative-path"
            for key in ("XDG_CONFIG_HOME", "XDG_DATA_HOME", "XDG_CACHE_HOME")
        })
        super().setUp()

    def test_profile_dir(self):
        self.client.navigate(self.about_support)

        profile_subdir = self.get_asserted_profile_subdir()
        self.assertTrue(
            profile_subdir.startswith(".local/share/firefox/profiles"),
            "Profile is under '.local/share/firefox/profiles'",
        )

        self.assert_xdg_directories('.config/firefox', '.local/share/firefox', '.cache/firefox')
