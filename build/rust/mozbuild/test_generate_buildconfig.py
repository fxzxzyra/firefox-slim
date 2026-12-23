# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL was not distributed with this
# file, You can obtain one at http://mozilla.org/MPL/2.0/.

import io
import os
import sys
import unittest
from unittest.mock import patch

import buildconfig
from mozunit import main

sys.path.insert(0, os.path.dirname(__file__))

from generate_buildconfig import generate, generate_objdir_flags


class TestGenerateObjdirFlags(unittest.TestCase):
    def generate(self, flags):
        with patch.object(buildconfig, "topobjdir", "/obj"), patch.object(
            buildconfig, "substs", {"NSPR_CFLAGS": flags}
        ):
            return generate_objdir_flags("NSPR_CFLAGS")

    def assertFlags(self, flags, expected):
        self.assertEqual(
            self.generate(flags),
            "pub static NSPR_CFLAGS: crate::Flags = "
            f"crate::Flags::new(|| vec![{expected}]);\n",
        )

    def test_in_tree(self):
        self.assertFlags(
            ["-I/obj/dist/include/nspr"],
            'crate::objdir_flag("-I", "/dist/include/nspr")',
        )

    def test_objdir_only(self):
        self.assertFlags(["-I/obj"], 'crate::objdir_flag("-I", "")')

    def test_system(self):
        self.assertFlags(["-I/usr/include/nspr"], '"-I/usr/include/nspr"')

    def test_objdir_sibling(self):
        self.assertFlags(["-I/obj-other/include"], '"-I/obj-other/include"')

    def test_mixed(self):
        self.assertFlags(
            ["-I/obj/dist/include/nspr", "-DFOO"],
            'crate::objdir_flag("-I", "/dist/include/nspr"), "-DFOO"',
        )

    def test_unset(self):
        self.assertFlags(None, "")


class TestGenerateInstallPaths(unittest.TestCase):
    def test_crashreporter_install_paths(self):
        values = {
            "MOZ_APP_BINDIR_FROM_LIBEXEC": "../../bin",
            "MOZ_APP_LIBDIR_FROM_LIBEXEC": "../../lib/firefox",
            "MOZ_APP_DATADIR_FROM_LIBEXEC": "../../share/firefox",
        }
        output = io.StringIO()
        with patch.dict(
            buildconfig.__dict__,
            {"topobjdir": "/obj", "substs": values, "defines": {}},
        ):
            generate(output)
        declarations = output.getvalue().splitlines()
        for name, path in values.items():
            with self.subTest(name=name):
                literal = path.replace(".", r"\u{2e}")
                self.assertIn(f'pub const {name}: &str = "{literal}";', declarations)


class TestGenerateSqliteLinkage(unittest.TestCase):
    def test_selected_sqlite_library(self):
        for system in (False, True):
            with self.subTest(system=system):
                output = io.StringIO()
                libraries = ["-L/runtime/lib", "-lsqlite3"] if system else []
                with patch.dict(
                    buildconfig.__dict__,
                    {
                        "topobjdir": "/obj",
                        "substs": {
                            "MOZ_SYSTEM_SQLITE": system,
                            "MOZ_SQLITE_LIBS": libraries,
                        },
                        "defines": {"MOZ_SYSTEM_SQLITE": system},
                    },
                ):
                    generate(output)
                generated = output.getvalue()
                self.assertIn(
                    f"pub const MOZ_SYSTEM_SQLITE: bool = {str(system).lower()};",
                    generated,
                )
                library = "sqlite3" if system else "mozsqlite3"
                self.assertIn(
                    f'pub const NSS_LINK_DYLIBS: [&str; 8] = ["{library}",',
                    generated,
                )
                for flag in libraries:
                    self.assertIn(f'"{flag}"', generated)


if __name__ == "__main__":
    main()
