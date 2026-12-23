# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL was not distributed with this
# file, You can obtain one at http://mozilla.org/MPL/2.0/.

from functools import cached_property

from mozunit import main

from common import BaseConfigureTest, ConfigureTestSandbox
from mozbuild.util import ReadOnlyNamespace


def sandbox_class(platform):
    class ConfigureTestSandboxOverridingPlatform(ConfigureTestSandbox):
        @cached_property
        def _wrapped_sys(self):
            sys = {}
            exec("from sys import *", sys)
            sys["platform"] = platform
            return ReadOnlyNamespace(**sys)

    return ConfigureTestSandboxOverridingPlatform


class TargetTest(BaseConfigureTest):
    def get_target(self, args, env={}):
        if "linux" in self.HOST:
            platform = "linux2"
        elif "mingw" in self.HOST or "windows" in self.HOST:
            platform = "win32"
        elif "openbsd6" in self.HOST:
            platform = "openbsd6"
        elif "apple-darwin" in self.HOST:
            platform = "darwin"
        else:
            raise Exception(f"Missing platform for HOST {self.HOST}")
        sandbox = self.get_sandbox({}, {}, args, env, cls=sandbox_class(platform))
        return sandbox._value_for(sandbox["target"]).alias


class TestTargetLinux(TargetTest):
    def test_target(self):
        self.assertEqual(self.get_target([]), self.HOST)
        self.assertEqual(self.get_target(["--target=i686"]), "i686-pc-linux-gnu")
        self.assertEqual(
            self.get_target(["--target=i686-unknown-linux-gnu"]),
            "i686-unknown-linux-gnu",
        )
        self.assertEqual(
            self.get_target(["--target=i686-pc-windows-msvc"]), "i686-pc-windows-msvc"
        )


class TestTargetWindows(TargetTest):
    # BaseConfigureTest uses this as the return value for config.guess
    HOST = "i686-pc-windows-msvc"

    def test_target(self):
        self.assertEqual(self.get_target([]), self.HOST)
        self.assertEqual(
            self.get_target(["--target=x86_64-pc-windows-msvc"]),
            "x86_64-pc-windows-msvc",
        )
        self.assertEqual(self.get_target(["--target=x86_64"]), "x86_64-pc-windows-msvc")

        # The tests above are actually not realistic, because most Windows
        # machines will have a few environment variables that make us not
        # use config.guess.

        # 32-bits process on x86_64 host.
        env = {
            "PROCESSOR_ARCHITECTURE": "x86",
            "PROCESSOR_ARCHITEW6432": "AMD64",
        }
        self.assertEqual(self.get_target([], env), "x86_64-pc-windows-msvc")
        self.assertEqual(
            self.get_target(["--target=i686-pc-windows-msvc"]), "i686-pc-windows-msvc"
        )
        self.assertEqual(self.get_target(["--target=i686"]), "i686-pc-windows-msvc")

        # 64-bits process on x86_64 host.
        env = {
            "PROCESSOR_ARCHITECTURE": "AMD64",
        }
        self.assertEqual(self.get_target([], env), "x86_64-pc-windows-msvc")
        self.assertEqual(
            self.get_target(["--target=i686-pc-windows-msvc"]), "i686-pc-windows-msvc"
        )
        self.assertEqual(self.get_target(["--target=i686"]), "i686-pc-windows-msvc")

        # 32-bits process on x86 host.
        env = {
            "PROCESSOR_ARCHITECTURE": "x86",
        }
        self.assertEqual(self.get_target([], env), "i686-pc-windows-msvc")
        self.assertEqual(
            self.get_target(["--target=x86_64-pc-windows-msvc"]),
            "x86_64-pc-windows-msvc",
        )
        self.assertEqual(self.get_target(["--target=x86_64"]), "x86_64-pc-windows-msvc")

        # While host autodection will give us a -windows-msvc triplet, setting host
        # is expecting to implicitly set the target.
        self.assertEqual(
            self.get_target(["--host=x86_64-pc-windows-gnu"]), "x86_64-pc-windows-gnu"
        )


class TestTargetOpenBSD(TargetTest):
    # config.guess returns amd64 on OpenBSD, which we need to pass through to
    # config.sub so that it canonicalizes to x86_64.
    HOST = "amd64-unknown-openbsd6.4"

    def test_target(self):
        self.assertEqual(self.get_target([]), "x86_64-unknown-openbsd6.4")

    def config_sub(self, stdin, args):
        if args[0] == "amd64-unknown-openbsd6.4":
            return 0, "x86_64-unknown-openbsd6.4", ""
        return super().config_sub(stdin, args)


class TestConfVars(BaseConfigureTest):
    def test_removed_project(self):
        with self.assertRaises(SystemExit) as error:
            self.get_sandbox({}, {}, ["--enable-project=mobile/android"])
        self.assertEqual(error.exception.code, 1)

    def test_loading(self):
        sandbox = self.get_sandbox(
            paths={},
            config={},
            args=[
                "--enable-project=python/mozbuild/mozbuild/test/configure/data/confvars"
            ],
        )
        self.assertEqual(
            list(sandbox._helper),
            ["CONFVAR= a b c", "OTHER_CONFVAR=d"],
        )


if __name__ == "__main__":
    main()
