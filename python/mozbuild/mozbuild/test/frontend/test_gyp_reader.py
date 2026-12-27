# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL was not distributed with this
# file, You can obtain one at http://mozilla.org/MPL/2.0/.

import os
import unittest
from types import SimpleNamespace
from unittest import mock

import mozpack.path as mozpath
from mozunit import main

from mozbuild.frontend.gyp_reader import GypProcessor
from mozbuild.frontend.reader import BuildReader
from mozbuild.test.common import MockConfig

data_path = mozpath.join(mozpath.abspath(mozpath.dirname(__file__)), "data")


class TestGypProcessor(unittest.TestCase):
    def test_empty_include_dirs(self):
        config = MockConfig(
            mozpath.join(data_path, "gyp-env"),
            extra_substs={"CC_TYPE": "clang", "OS_TARGET": "Linux"},
        )
        attrs = SimpleNamespace(
            no_chromium=True,
            no_unified=True,
            variables={},
            sandbox_vars={},
            install_static_libs=[],
        )
        for relative_path in ("test.gyp", "../gyp-env/test.gyp"):
            path = mozpath.join(config.topsrcdir, relative_path)
            with self.subTest(path=relative_path):
                with BuildReader(config)._gyp_worker_pool as executor:
                    processor = GypProcessor(
                        config, attrs, path, "out", executor, {}, []
                    )
                    (context,) = processor.results

                self.assertEqual(context["LIBRARY_NAME"], "test")
                self.assertEqual(
                    [str(path) for path in context["LOCAL_INCLUDES"]],
                    ["%/usr/include"],
                )

    @mock.patch.dict(os.environ)
    def test_env_does_not_leak(self):
        os.environ.pop("CC", None)
        os.environ.pop("CFLAGS", None)
        config = MockConfig(
            mozpath.join(data_path, "gyp-env"),
            extra_substs={
                "CC_TYPE": "clang",
                "CC": ["/path/to/clang", "--target=x86_64-unknown-linux-gnu"],
                "CC_BASE_FLAGS": ["-fno-foo"],
            },
        )
        gyp_dir_attrs = SimpleNamespace(no_chromium=True, variables={})
        path = mozpath.join(config.topsrcdir, "test.gyp")
        with BuildReader(config)._gyp_worker_pool as executor:
            processor = GypProcessor(
                config, gyp_dir_attrs, path, "out", executor, {}, []
            )
            # The variables must not be set in the calling process, as they
            # would be inherited by unrelated subprocesses (bug 2072855).
            self.assertNotIn("CC", os.environ)
            self.assertNotIn("CFLAGS", os.environ)

            _, targets, _ = processor._gyp_loader_future.result()

        self.assertNotIn("CC", os.environ)
        self.assertNotIn("CFLAGS", os.environ)

        # But gyp itself should see them.
        (target,) = targets.values()
        self.assertEqual(
            target["configurations"]["Release"]["defines"],
            [
                "TEST_CC=/path/to/clang --target=x86_64-unknown-linux-gnu",
                "TEST_CFLAGS=-fno-foo",
            ],
        )


if __name__ == "__main__":
    main()
