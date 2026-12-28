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
        sandbox = self.get_sandbox({}, {}, args, env, cls=sandbox_class("linux"))
        return sandbox._value_for(sandbox["target"]).alias


class TestTargetLinux(TargetTest):
    def test_target(self):
        self.assertEqual(self.get_target([]), self.HOST)
        self.assertEqual(self.get_target(["--target=i686"]), "i686-pc-linux-gnu")
        self.assertEqual(
            self.get_target(["--target=i686-unknown-linux-gnu"]),
            "i686-unknown-linux-gnu",
        )


class TestTargetCanonicalization(TargetTest):
    # A non-canonical CPU name must pass through to
    # config.sub so that it canonicalizes to x86_64.
    HOST = "amd64-unknown-linux-gnu"

    def test_target(self):
        self.assertEqual(self.get_target([]), "x86_64-unknown-linux-gnu")

    def config_sub(self, stdin, args):
        if args[0] == "amd64-unknown-linux-gnu":
            return 0, "x86_64-unknown-linux-gnu", ""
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
