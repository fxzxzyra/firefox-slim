# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL was not distributed with this
# file, You can obtain one at http://mozilla.org/MPL/2.0/.

import os

from buildconfig import topsrcdir
from mozpack import path as mozpath
from mozunit import MockedOpen, main
from test_toolchain_helpers import CompilerResult

from common import BaseConfigureTest
from mozbuild.configure.options import InvalidOptionError
from mozbuild.configure.util import Version


class TestToolkitMozConfigure(BaseConfigureTest):
    def test_moz_configure_options(self):
        def get_value_for(args=[], environ={}, mozconfig=""):
            sandbox = self.get_sandbox({}, {}, args, environ, mozconfig)

            # Add a fake old-configure option
            sandbox.option_impl(
                "--with-foo", nargs="*", help="Help missing for old configure options"
            )

            # Remove all implied options, otherwise, getting
            # all_configure_options below triggers them, and that triggers
            # configure parts that aren't expected to run during this test.
            del sandbox._implied_options[:]
            result = sandbox._value_for(sandbox["all_configure_options"])
            shell = mozpath.abspath("/bin/sh")
            return result.replace("CONFIG_SHELL=%s " % shell, "")

        self.assertEqual(
            "--enable-application=browser",
            get_value_for(["--enable-application=browser"]),
        )

        self.assertEqual(
            "--enable-application=browser MOZ_VTUNE=1",
            get_value_for(["--enable-application=browser", "MOZ_VTUNE=1"]),
        )

        value = get_value_for(
            environ={"MOZ_VTUNE": "1"},
            mozconfig="ac_add_options --enable-application=browser",
        )

        self.assertEqual("--enable-application=browser MOZ_VTUNE=1", value)

        # --disable-js-shell is the default, so it's filtered out.
        self.assertEqual(
            "--enable-application=browser",
            get_value_for(["--enable-application=browser", "--disable-js-shell"]),
        )

        # Normally, --without-foo would be filtered out because that's the
        # default, but since it is a (fake) old-configure option, it always
        # appears.
        self.assertEqual(
            "--enable-application=browser --without-foo",
            get_value_for(["--enable-application=browser", "--without-foo"]),
        )
        self.assertEqual(
            "--enable-application=browser --with-foo",
            get_value_for(["--enable-application=browser", "--with-foo"]),
        )

        self.assertEqual(
            "--enable-application=browser '--with-foo=foo bar'",
            get_value_for(["--enable-application=browser", "--with-foo=foo bar"]),
        )

    def test_linux_application_binary_directory(self):
        for prefix, libdir in [
            ("/app", "/app/lib"),
            ("/usr", "/usr/lib64"),
            ("/opt/firefox", "/usr/lib/x86_64-linux-gnu"),
        ]:
            with self.subTest(prefix=prefix, libdir=libdir):
                sandbox = self.get_sandbox(
                    {},
                    {},
                    [
                        "--enable-application=browser",
                        "--prefix=" + prefix,
                        "--libdir=" + libdir,
                    ],
                )
                relative = sandbox.get_config("MOZ_APP_BINDIR_FROM_LIBDIR")
                self.assertEqual(
                    os.path.normpath(os.path.join(libdir, "firefox", relative)),
                    os.path.join(prefix, "bin"),
                )

    def test_linux_audio_backends(self):
        backends = ("alsa", "jack", "pulseaudio")
        selections = [[], *[[backend] for backend in backends], list(backends)]
        for selected in selections:
            with self.subTest(backends=selected):
                args = ["--enable-application=browser"]
                args.append(
                    "--enable-audio-backends=" + ",".join(selected)
                    if selected
                    else "--disable-audio-backends"
                )
                sandbox = self.get_sandbox({}, {}, args)
                for backend in backends:
                    self.assertEqual(
                        sandbox._value_for(sandbox["imply_" + backend]),
                        True if backend in selected else None,
                    )

        sandbox = self.get_sandbox({}, {}, ["--enable-application=browser"])
        self.assertTrue(sandbox._value_for(sandbox["imply_pulseaudio"]))
        self.assertIsNone(sandbox._value_for(sandbox["imply_alsa"]))
        self.assertIsNone(sandbox._value_for(sandbox["imply_jack"]))

        for backend in (
            "aaudio",
            "audiounit",
            "opensl",
            "oss",
            "sndio",
            "sunaudio",
            "wasapi",
        ):
            with self.subTest(unsupported=backend):
                with self.assertRaises(InvalidOptionError):
                    sandbox = self.get_sandbox(
                        {},
                        {},
                        [
                            "--enable-application=browser",
                            "--enable-audio-backends=" + backend,
                        ],
                    )
                    sandbox._value_for(sandbox["imply_alsa"])

    def test_optional_system_libraries(self):
        sandbox = self.get_sandbox({}, {}, ["--enable-application=browser"])
        self.assertIsNone(sandbox.get_config("MOZ_SYSTEM_SQLITE"))
        self.assertIsNone(sandbox.get_config("MOZ_SQLITE_LIBS"))
        self.assertIsNone(sandbox.get_config("MOZ_SYSTEM_LIBVPX"))
        self.assertIsNone(sandbox.get_config("MOZ_SYSTEM_ZSTD"))
        self.assertIsNone(sandbox.get_config("MOZ_SYSTEM_LZ4"))
        self.assertIsNone(sandbox.get_config("MOZ_JPEG_LIBS"))
        self.assertIsNone(sandbox.get_config("MOZ_ENABLE_LIBPROXY"))
        self.assertIsNone(sandbox.get_config("MOZ_OFFICIAL_BRANDING"))

        sandbox = self.get_sandbox(
            {},
            {},
            ["--enable-application=browser"],
            {},
            mozconfig="ac_add_options --without-system-lz4",
        )
        self.assertIsNone(sandbox.get_config("MOZ_SYSTEM_LZ4"))
        self.assertIsNone(sandbox.get_config("MOZ_LZ4_LIBS"))

        sandbox = self.get_sandbox(
            {}, {}, ["--enable-application=browser", "--with-system-jpeg"]
        )
        self.assertEqual(sandbox.get_config("MOZ_JPEG_LIBS"), ("-ljpeg",))

    def test_system_library_package_requirements(self):
        packages = [
            (
                "brotli",
                "MOZ_BROTLI",
                "libbrotlidec >= 1.2.0 libbrotlienc >= 1.2.0 libbrotlicommon >= 1.2.0",
                "-lbrotlidec -lbrotlienc -lbrotlicommon",
            ),
            ("sqlite", "MOZ_SQLITE", "sqlite3 >= 3.53.4", "-lsqlite3"),
            ("ogg", "MOZ_OGG", "ogg >= 1.3.6", "-logg"),
            ("zstd", "MOZ_ZSTD", "libzstd >= 1.5.7", "-lzstd"),
            ("lz4", "MOZ_LZ4", "liblz4 >= 1.10.0", "-llz4"),
        ]
        for name, prefix, requirement, libraries in packages:
            for available in (True, False):
                with self.subTest(library=name, available=available):
                    checked = []
                    cflags = f"-I/runtime/{name}/include"

                    def pkg_config(_, args):
                        args = tuple(arg for arg in args if arg != "--dont-define-prefix")
                        if args[0] == "--version":
                            return 0, "0.29.2", ""
                        if args[0] == "--about":
                            return 1, "", ""
                        if args[0:2] == ("--errors-to-stdout", "--print-errors"):
                            checked.append(args[2])
                            return (0, "", "") if available else (1, "Missing library", "")
                        if args[0] == "--cflags":
                            return 0, cflags, ""
                        if args[0] == "--libs":
                            return 0, libraries, ""
                        self.fail(f"Unexpected pkg-config arguments: {args}")

                    sandbox = self.get_sandbox(
                        {mozpath.abspath("/usr/bin/pkg-config"): pkg_config},
                        {},
                        ["--enable-application=browser", f"--with-system-{name}"],
                        {"PATH": "/usr/bin"},
                    )
                    if available:
                        self.assertEqual(
                            sandbox.get_config(f"{prefix}_LIBS"), tuple(libraries.split())
                        )
                        self.assertEqual(sandbox.get_config(f"{prefix}_CFLAGS"), (cflags,))
                    else:
                        with self.assertRaises(SystemExit):
                            sandbox.get_config(f"{prefix}_LIBS")
                    self.assertEqual(checked, [requirement])

    def test_bundled_codecs_selection(self):
        options = ["ogg", "opus", "vorbis", "libvpx", "av1"]
        cases = [([], True), (options, None)]
        for bundled in options:
            cases.append(([option for option in options if option != bundled], True))
        for external, expected in cases:
            with self.subTest(external=external):
                sandbox = self.get_sandbox(
                    {},
                    {},
                    [
                        "--enable-application=browser",
                        *[f"--with-system-{option}" for option in external],
                    ],
                )
                self.assertEqual(sandbox.get_config("MOZ_BUNDLED_CODECS"), expected)

    def test_eme_modules(self):
        for args, expected in (([], ("widevine",)), (["--disable-eme"], [])):
            with self.subTest(args=args):
                sandbox = self.get_sandbox(
                    {}, {}, ["--enable-application=browser", *args]
                )
                self.assertEqual(sandbox.get_config("MOZ_EME_MODULES"), expected)

    def test_linux_package_paths_and_compression(self):
        for profile_use in (False, True):
            for package_format in (None, "TAR", "TGZ", "XZ", "BZ2", "ZIP"):
                with self.subTest(profile_use=profile_use, format=package_format):
                    args = [
                        "--enable-application=browser",
                    ]
                    if package_format:
                        args.append(f"MOZ_PKG_FORMAT={package_format}")
                    if profile_use:
                        args.append("--enable-profile-use")
                    sandbox = self.get_sandbox({}, {}, args)
                    self.assertEqual(sandbox.get_config("MOZ_PKG_BINPATH"), "bin")
                    self.assertEqual(sandbox.get_config("MOZ_PKG_RESPATH"), "bin")
                    self.assertEqual(sandbox.get_config("OMNIJAR_NAME"), "omni.ja")
                    self.assertEqual(sandbox.get_config("JAR_COMPRESSION"), "none")
                    self.assertEqual(sandbox.get_config("MOZ_PKG_DIR_DEFAULT"), "firefox")
                    selected_format = package_format or "XZ"
                    self.assertEqual(sandbox.get_config("MOZ_PKG_FORMAT"), selected_format)
                    self.assertEqual(
                        sandbox.get_config("MOZ_PACKAGE_EXTRA_ARGS"),
                        "--strong-compression"
                        if selected_format == "XZ" and profile_use
                        else "",
                    )

    def test_developer_options(self, milestone="42.0a1"):
        def get_value(args=[], environ={}):
            sandbox = self.get_sandbox({}, {}, args, environ)
            return sandbox._value_for(sandbox["developer_options"])

        milestone_path = os.path.join(topsrcdir, "config", "milestone.txt")
        with MockedOpen({milestone_path: milestone}):
            # developer options are enabled by default on "nightly" milestone
            # only
            self.assertEqual(get_value(), "a" in milestone or None)

            self.assertEqual(get_value(["--enable-release"]), None)

            self.assertEqual(get_value(environ={"MOZILLA_OFFICIAL": 1}), None)

            self.assertEqual(
                get_value(["--enable-release"], environ={"MOZILLA_OFFICIAL": 1}), None
            )

            with self.assertRaises(InvalidOptionError):
                get_value(["--disable-release"], environ={"MOZILLA_OFFICIAL": 1})

            self.assertEqual(get_value(environ={"MOZ_AUTOMATION": 1}), None)

    def test_developer_options_release(self):
        self.test_developer_options("42.0")

    def get_milestone(self, args=[]):
        sandbox = self.get_sandbox({}, {}, args, {})
        return sandbox._value_for(sandbox["milestone"])

    def test_early_beta_or_earlier(self, milestone="42.0a1"):
        milestone_path = os.path.join(topsrcdir, "config", "milestone.txt")
        with MockedOpen({milestone_path: milestone}):
            m = self.get_milestone()
            self.assertIn(m.is_early_beta_or_earlier, (True, None))
            self.assertEqual(m.is_early_beta_or_earlier, m.is_nightly)

    def test_early_beta_or_earlier_beta(self):
        self.test_early_beta_or_earlier("42.0b1")

    def test_early_beta_or_earlier_release(self):
        self.test_early_beta_or_earlier("42.0")

    def test_as_milestone_never_enables_early_beta_or_earlier(self):
        milestone_path = os.path.join(topsrcdir, "config", "milestone.txt")
        with MockedOpen({milestone_path: "42.0a1"}):
            for as_milestone in ("beta", "early-beta", "late-beta", "release"):
                m = self.get_milestone([f"--as-milestone={as_milestone}"])
                self.assertIsNone(m.is_early_beta_or_earlier, as_milestone)

    def test_wasm_flags(self):
        def get_values(environ={}):
            sandbox = self.get_sandbox({}, {}, [], environ)
            return (
                sandbox._value_for(sandbox["wasm_cflags"]),
                sandbox._value_for(sandbox["wasm_cxxflags"]),
            )

        defaults = ["-fno-exceptions", "-fno-strict-aliasing"]
        self.assertEqual(get_values(), (defaults, defaults))
        self.assertEqual(
            get_values({"WASM_CFLAGS": "-fcolor-diagnostics -DFOO"}),
            (defaults + ["-fcolor-diagnostics", "-DFOO"], defaults),
        )
        self.assertEqual(
            get_values({"WASM_CXXFLAGS": "-fcolor-diagnostics '-DBAR=a b'"}),
            (defaults, defaults + ["-fcolor-diagnostics", "-DBAR=a b"]),
        )

    def test_elfhack(self):
        class ReadElf:
            def __init__(self, with_relr):
                self.with_relr = with_relr

            def __call__(self, stdin, args):
                assert len(args) == 2 and args[0] == "-d"
                if self.with_relr:
                    return 0, " 0x0000023 (DT_RELR)     0x1000\n", ""
                return 0, "", ""

        class MockCC:
            def __init__(self, have_pack_relative_relocs, have_arc4random):
                self.have_pack_relative_relocs = have_pack_relative_relocs
                self.have_arc4random = have_arc4random

            def __call__(self, stdin, args):
                if args == ["--version"]:
                    return 0, "mockcc", ""
                if "-Wl,--version" in args:
                    assert len(args) <= 2
                    if len(args) == 1 or args[0] == "-fuse-ld=bfd":
                        return 0, "GNU ld", ""
                    if args[0] == "-fuse-ld=lld":
                        return 0, "LLD", ""
                    if args[0] == "-fuse-ld=gold":
                        return 0, "GNU gold", ""
                elif "-Wl,-z,pack-relative-relocs" in args:
                    if self.have_pack_relative_relocs:
                        return 0, "", ""
                    else:
                        return 1, "", "Unknown flag"

                # Assume the first argument is an input file.
                with open(args[0]) as fh:
                    if "arc4random()" in fh.read():
                        if self.have_arc4random:
                            return 0, "", ""
                        else:
                            return 1, "", "Undefined symbol"
                assert False

        def get_values(mockcc, readelf, args=[]):
            sandbox = self.get_sandbox(
                {
                    "/usr/bin/mockcc": mockcc,
                    "/usr/bin/readelf": readelf,
                },
                {},
                ["--disable-bootstrap", "--disable-release"] + args,
            )
            # Trick the sandbox into not running too much
            dep = sandbox._depends[sandbox["c_compiler"]]
            sandbox._dependency_overrides[dep] = CompilerResult(
                compiler="/usr/bin/mockcc",
                language="C",
                type="clang",
                version=Version("16.0"),
                flags=[],
            )
            dep = sandbox._depends[sandbox["readelf"]]
            sandbox._dependency_overrides[dep] = "/usr/bin/readelf"

            return (
                sandbox._value_for(sandbox["select_linker"]).KIND,
                sandbox._value_for(sandbox["pack_relative_relocs_flags"]),
                sandbox._value_for(sandbox["which_elf_hack"]),
            )

        PACK = ["-Wl,-z,pack-relative-relocs"]
        # The typical case with a bootstrap build: linker supports pack-relative-relocs,
        # but glibc is old and doesn't.
        mockcc = MockCC(True, False)
        readelf = ReadElf(True)
        self.assertEqual(get_values(mockcc, readelf), ("lld", None, "relr"))
        self.assertEqual(
            get_values(mockcc, readelf, ["--enable-release"]), ("lld", None, "relr")
        )
        self.assertEqual(
            get_values(mockcc, readelf, ["--enable-elf-hack"]), ("lld", None, "relr")
        )
        self.assertEqual(
            get_values(mockcc, readelf, ["--enable-elf-hack=relr"]),
            ("lld", None, "relr"),
        )
        # LLD is picked by default and enabling elfhack fails because of that.
        with self.assertRaises(SystemExit):
            get_values(mockcc, readelf, ["--enable-elf-hack=legacy"])
        # If we force to use BFD ld, it works.
        self.assertEqual(
            get_values(
                mockcc, readelf, ["--enable-elf-hack=legacy", "--enable-linker=bfd"]
            ),
            ("bfd", None, "legacy"),
        )

        for mockcc, readelf in (
            # Linker doesn't support pack-relative-relocs. Glibc is old.
            (MockCC(False, False), ReadElf(False)),
            # Linker doesn't support pack-relative-relocs. Glibc is new.
            (MockCC(False, True), ReadElf(False)),
            # Linker doesn't error out for unknown flags. Glibc is old.
            (MockCC(True, False), ReadElf(False)),
            # Linker doesn't error out for unknown flags. Glibc is new.
            (MockCC(True, True), ReadElf(False)),
        ):
            self.assertEqual(get_values(mockcc, readelf), ("lld", None, None))
            self.assertEqual(
                get_values(mockcc, readelf, ["--enable-release"]),
                ("lld", None, None),
            )
            with self.assertRaises(SystemExit):
                get_values(mockcc, readelf, ["--enable-elf-hack"])
            with self.assertRaises(SystemExit):
                get_values(mockcc, readelf, ["--enable-elf-hack=relr"])
            # LLD is picked by default and enabling elfhack fails because of that.
            with self.assertRaises(SystemExit):
                get_values(mockcc, readelf, ["--enable-elf-hack=legacy"])
            # If we force to use BFD ld, it works.
            self.assertEqual(
                get_values(
                    mockcc, readelf, ["--enable-elf-hack", "--enable-linker=bfd"]
                ),
                ("bfd", None, "legacy"),
            )
            self.assertEqual(
                get_values(
                    mockcc, readelf, ["--enable-elf-hack=legacy", "--enable-linker=bfd"]
                ),
                ("bfd", None, "legacy"),
            )

        # Linker supports pack-relative-relocs, and glibc too. We use pack-relative-relocs
        # unless elfhack is explicitly enabled.
        mockcc = MockCC(True, True)
        readelf = ReadElf(True)
        self.assertEqual(get_values(mockcc, readelf), ("lld", PACK, None))
        self.assertEqual(
            get_values(mockcc, readelf, ["--enable-release"]), ("lld", PACK, None)
        )
        self.assertEqual(
            get_values(mockcc, readelf, ["--enable-elf-hack"]),
            ("lld", None, "relr"),
        )
        self.assertEqual(
            get_values(mockcc, readelf, ["--enable-elf-hack=relr"]),
            ("lld", None, "relr"),
        )
        # LLD is picked by default and enabling elfhack fails because of that.
        with self.assertRaises(SystemExit):
            get_values(mockcc, readelf, ["--enable-elf-hack=legacy"])
        # If we force to use BFD ld, it works.
        self.assertEqual(
            get_values(mockcc, readelf, ["--enable-elf-hack", "--enable-linker=bfd"]),
            ("bfd", None, "relr"),
        )
        self.assertEqual(
            get_values(
                mockcc, readelf, ["--enable-elf-hack=legacy", "--enable-linker=bfd"]
            ),
            ("bfd", None, "legacy"),
        )


if __name__ == "__main__":
    main()
