import os
import subprocess
import tempfile

import mozfile
from marionette_driver.marionette import Marionette
from marionette_harness import MarionetteTestCase


class XdgConfigHomeTestCase(MarionetteTestCase):
    about_support = "about:support"

    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        self._created_dirs = []

        self.tmproot = tempfile.mkdtemp(prefix="mozrunner-xdg_config-test")

        self.bin = None
        self.tmphome = os.path.join(self.tmproot, "DEFAULT")
        self.homedir = self.get_home_root()

        self._env = self._marionette_weakref().instance.runner.env.copy()
        for key in ("XDG_CONFIG_HOME", "XDG_DATA_HOME", "XDG_CACHE_HOME", "FLATPAK_ID"):
            self._env.pop(key, None)
        self._env.update({"HOME": self.homedir, "MOZ_REMOTE_ALLOW_SYSTEM_ACCESS": "1"})

        self.process_handler = None

    def setUp(self):
        super().setUp()

        if not self.bin:
            self.bin = self.marionette.instance.binary

        self._cmd = [
            self.bin,
            "--headless",
            "-marionette",
        ]

        self.marionette.quit(in_app=False)
        self.client = Marionette(host="127.0.0.1", port=2828)

        self.start()
        self.client.start_session()

    def tearDown(self):
        self.process_handler.kill()
        self.process_handler.wait()
        self.process_handler = None

        self.client = None

        super().tearDown()

        self.cleanup()

    def start(self):
        self.assert_safe_homedir()
        self.process_handler = subprocess.Popen(self._cmd, env=self._env)

    def assert_safe_homedir(self):
        assert "mozrunner-xdg_config-test" in self.homedir, (
            f"HOME is not real user's home: {self.homedir}"
        )

    def get_home_root(self):
        rv = tempfile.mkdtemp(prefix="{}.".format("run"), dir=self.tmproot)
        self._created_dirs.append(rv)
        return rv

    def make_product_root(self, subpath):
        product_root = os.path.join(self.homedir, subpath)
        assert not os.path.exists(product_root), f"no {product_root}"
        os.makedirs(product_root)

        profiles_ini_path = os.path.join(product_root, "profiles.ini")
        assert not os.path.exists(profiles_ini_path)
        with open(profiles_ini_path, "w") as profiles_ini:
            profiles_ini.write(
                """
[General]
StartWithLastProfile=1
Version=2
"""
            )
        return product_root

    def find_one_existing_test_run_directory(self):
        dirs = os.listdir(self.tmproot)
        test_dir = list(filter(lambda e: e.startswith("run."), dirs))
        assert len(test_dir) == 1
        return os.path.join(self.tmproot, test_dir[0])

    def find_one_profile_run_dir(self):
        test_dir_walk = list(os.walk(self.homedir))
        maybe_profile = list(
            filter(lambda e: "compatibility.ini" in e[2], test_dir_walk)
        )
        assert len(maybe_profile) == 1
        (profile_dir, _, _) = maybe_profile[0]
        return profile_dir

    def cleanup(self):
        for d in self._created_dirs:
            mozfile.remove(d)
            assert not os.path.exists(d)

        if self.tmproot:
            mozfile.remove(self.tmproot)
            assert not os.path.exists(self.tmproot)

    def get_process_env_value(self, name):
        with self.client.using_context(self.client.CONTEXT_CHROME):
            rv = self.client.execute_script(
                f"""
                return Services.env.get("{name}");
                """
            )
        return rv

    def get_directory(self, key):
        with self.client.using_context(self.client.CONTEXT_CHROME):
            return self.client.execute_script(
                "return Services.dirsvc.get(arguments[0], Ci.nsIFile).path;",
                script_args=[key],
            )

    def get_profile_dir(self):
        return self.get_directory("ProfD")

    def assert_xdg_directories(self, config, data, cache):
        for key, path in (("UAppCfg", config), ("UAppData", data), ("DefProfLRt", os.path.join(cache, "profiles"))):
            self.assertEqual(self.get_directory(key), os.path.join(self.homedir, path))
        self.assertTrue(os.path.isfile(os.path.join(self.homedir, config, "profiles.ini")))
        self.assertFalse(os.path.exists(os.path.join(self.homedir, data, "profiles.ini")))
        self.assertEqual(
            os.path.commonpath((self.get_profile_dir(), os.path.join(self.homedir, data, "profiles"))),
            os.path.join(self.homedir, data, "profiles"),
        )
        self.assertEqual(
            os.path.commonpath((self.get_directory("ProfLD"), os.path.join(self.homedir, cache, "profiles"))),
            os.path.join(self.homedir, cache, "profiles"),
        )

    def get_asserted_profile_subdir(self):
        profile_dir = self.get_profile_dir()
        self.assertEqual(os.path.commonpath((self.homedir, profile_dir)), self.homedir)
        return os.path.relpath(profile_dir, self.homedir)
