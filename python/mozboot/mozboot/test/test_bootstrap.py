# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL was not distributed with this
# file, You can obtain one at http://mozilla.org/MPL/2.0/.

import contextlib
import io
import shlex
import tempfile
import unittest
from pathlib import Path
from unittest.mock import MagicMock, call, patch

from mozunit import main

from mozboot import rust
from mozboot.base import BaseBootstrapper
from mozboot.bootstrap import CONFIGURE_SCCACHE, Bootstrapper
from mozboot.mozconfig import MozconfigBuilder


class TestSccacheMozconfig(unittest.TestCase):
    def _make_bootstrapper(
        self, artifact_mode=False, no_interactive=False, sccache_configure=False
    ):
        bootstrapper = Bootstrapper.__new__(Bootstrapper)
        bootstrapper.sccache_configure = sccache_configure
        bootstrapper.exclude = []
        bootstrapper.instance = MagicMock()
        bootstrapper.instance.artifact_mode = artifact_mode
        bootstrapper.instance.no_interactive = no_interactive
        return bootstrapper

    def test_non_artifact_interactive_accept(self):
        bootstrapper = self._make_bootstrapper()
        bootstrapper.instance.prompt_yesno.return_value = True
        builder = MozconfigBuilder()

        bootstrapper._maybe_configure_sccache(builder)

        self.assertIn("ac_add_options --with-ccache=sccache", builder.generate())
        bootstrapper.instance.prompt_yesno.assert_called_once_with(
            prompt=CONFIGURE_SCCACHE
        )

    def test_non_artifact_interactive_decline(self):
        bootstrapper = self._make_bootstrapper()
        bootstrapper.instance.prompt_yesno.return_value = False
        builder = MozconfigBuilder()

        bootstrapper._maybe_configure_sccache(builder)

        self.assertNotIn("ac_add_options --with-ccache=sccache", builder.generate())

    def test_non_artifact_non_interactive_flag_true(self):
        bootstrapper = self._make_bootstrapper(
            no_interactive=True, sccache_configure=True
        )
        builder = MozconfigBuilder()

        bootstrapper._maybe_configure_sccache(builder)

        self.assertIn("ac_add_options --with-ccache=sccache", builder.generate())
        bootstrapper.instance.prompt_yesno.assert_not_called()

    def test_non_artifact_non_interactive_flag_false(self):
        bootstrapper = self._make_bootstrapper(no_interactive=True)
        builder = MozconfigBuilder()

        bootstrapper._maybe_configure_sccache(builder)

        self.assertNotIn("ac_add_options --with-ccache=sccache", builder.generate())
        bootstrapper.instance.prompt_yesno.assert_not_called()

    def test_artifact_mode_skips_sccache(self):
        bootstrapper = self._make_bootstrapper(artifact_mode=True)
        builder = MozconfigBuilder()

        bootstrapper._maybe_configure_sccache(builder)

        self.assertNotIn("ac_add_options --with-ccache=sccache", builder.generate())
        bootstrapper.instance.prompt_yesno.assert_not_called()

    def test_private_package_bootstrap_configures_sccache(self):
        bootstrapper = self._make_bootstrapper()
        bootstrapper.instance.prompt_yesno.return_value = True
        builder = MozconfigBuilder()

        bootstrapper.maybe_install_private_packages_or_exit("browser", "git", builder)

        self.assertIn("ac_add_options --with-ccache=sccache", builder.generate())
        bootstrapper.instance.auto_bootstrap.assert_called_once_with("browser", [])
        bootstrapper.instance.ensure_sccache_packages.assert_called_once_with()
        self.assertLess(
            bootstrapper.instance.method_calls.index(
                call.auto_bootstrap("browser", [])
            ),
            bootstrapper.instance.method_calls.index(
                call.prompt_yesno(prompt=CONFIGURE_SCCACHE)
            ),
        )
        self.assertLess(
            bootstrapper.instance.method_calls.index(
                call.prompt_yesno(prompt=CONFIGURE_SCCACHE)
            ),
            bootstrapper.instance.method_calls.index(call.ensure_sccache_packages()),
        )


class TestAgenticTools(unittest.TestCase):
    def _make_bootstrapper(
        self, no_interactive=False, no_agentic_tools=False, tools_installed=False
    ):
        bootstrapper = Bootstrapper.__new__(Bootstrapper)
        bootstrapper.no_agentic_tools = no_agentic_tools
        bootstrapper.instance = MagicMock()
        bootstrapper.instance.no_interactive = no_interactive
        bootstrapper.instance.cargo_tools_installed.return_value = tools_installed
        bootstrapper.instance.npm_tools_installed.return_value = tools_installed
        return bootstrapper

    def test_interactive_accept(self):
        bootstrapper = self._make_bootstrapper()
        bootstrapper.instance.prompt_yesno.return_value = True

        bootstrapper.check_agentic_tools()

        bootstrapper.instance.prompt_yesno.assert_called_once()
        bootstrapper.instance.ensure_cargo_tools.assert_called_once_with()

    def test_interactive_decline(self):
        bootstrapper = self._make_bootstrapper()
        bootstrapper.instance.prompt_yesno.return_value = False

        bootstrapper.check_agentic_tools()

        bootstrapper.instance.prompt_yesno.assert_called_once()
        bootstrapper.instance.ensure_cargo_tools.assert_not_called()

    def test_interactive_already_installed(self):
        bootstrapper = self._make_bootstrapper(tools_installed=True)

        bootstrapper.check_agentic_tools()

        bootstrapper.instance.prompt_yesno.assert_not_called()
        bootstrapper.instance.ensure_cargo_tools.assert_called_once_with()

    def test_non_interactive(self):
        bootstrapper = self._make_bootstrapper(no_interactive=True)

        bootstrapper.check_agentic_tools()

        bootstrapper.instance.prompt_yesno.assert_not_called()
        bootstrapper.instance.ensure_cargo_tools.assert_called_once_with()

    def test_disabled_interactive(self):
        bootstrapper = self._make_bootstrapper(no_agentic_tools=True)

        bootstrapper.check_agentic_tools()

        bootstrapper.instance.prompt_yesno.assert_not_called()
        bootstrapper.instance.ensure_cargo_tools.assert_not_called()

    def test_disabled_non_interactive(self):
        bootstrapper = self._make_bootstrapper(
            no_interactive=True, no_agentic_tools=True
        )

        bootstrapper.check_agentic_tools()

        bootstrapper.instance.prompt_yesno.assert_not_called()
        bootstrapper.instance.ensure_cargo_tools.assert_not_called()

    def test_disabled_already_installed(self):
        bootstrapper = self._make_bootstrapper(
            no_agentic_tools=True, tools_installed=True
        )

        bootstrapper.check_agentic_tools()

        bootstrapper.instance.ensure_cargo_tools.assert_not_called()


class TestLinuxBootstrapSelection(unittest.TestCase):
    def test_supported_distributions(self):
        for distro_id, constructor, has_distro in [
            ("ubuntu", "DebianBootstrapper", True),
            ("fedora", "CentOSFedoraBootstrapper", True),
            ("gentoo", "GentooBootstrapper", False),
            ("solus", "SolusBootstrapper", False),
            ("arch", "ArchlinuxBootstrapper", False),
            ("aerynos", "AerynOsBootstrapper", False),
            ("void", "VoidBootstrapper", False),
            ("opensuse-tumbleweed", "OpenSUSEBootstrapper", False),
        ]:
            with self.subTest(distro=distro_id), patch(
                "mozboot.bootstrap.sys.platform", "linux"
            ), patch("mozboot.bootstrap.distro.id", return_value=distro_id), patch(
                "mozboot.bootstrap.distro.version", return_value="42"
            ), patch("mozboot.bootstrap.Path.exists", return_value=False), patch(
                "mozboot.bootstrap." + constructor
            ) as install:
                bootstrapper = Bootstrapper(no_interactive=True, no_system_changes=True)
                expected = {
                    "no_interactive": True,
                    "no_system_changes": True,
                    "version": "42",
                    "dist_id": distro_id,
                }
                if has_distro:
                    expected["distro"] = distro_id
                install.assert_called_once_with(**expected)
                self.assertIs(bootstrapper.instance, install.return_value)

    def test_unsupported_distribution(self):
        with patch("mozboot.bootstrap.sys.platform", "linux"), patch(
            "mozboot.bootstrap.distro.id", return_value="unsupported-linux"
        ), patch("mozboot.bootstrap.distro.version", return_value="42"), patch(
            "mozboot.bootstrap.Path.exists", return_value=False
        ):
            with self.assertRaises(NotImplementedError):
                Bootstrapper(no_system_changes=True)

    def test_non_linux_host_stops_before_distribution_detection(self):
        for host in ["win32", "darwin", "freebsd14", "openbsd7"]:
            with self.subTest(host=host), patch(
                "mozboot.bootstrap.sys.platform", host
            ), patch("mozboot.bootstrap.distro.id") as detect:
                with self.assertRaises(NotImplementedError):
                    Bootstrapper(no_system_changes=True)
                detect.assert_not_called()


class TestLinuxRustBootstrap(unittest.TestCase):
    def test_installer_selection(self):
        for machine, host in [
            ("x86_64", "x86_64-unknown-linux-gnu"),
            ("aarch64", "aarch64-unknown-linux-gnu"),
        ]:
            with self.subTest(machine=machine), patch(
                "mozboot.rust.sys.platform", "linux"
            ), patch("mozboot.rust.platform_mod.machine", return_value=machine):
                self.assertEqual(rust.platform(), host)
                self.assertEqual(
                    rust.rustup_url(host, "test-version"),
                    f"https://static.rust-lang.org/rustup/archive/test-version/{host}/rustup-init",
                )
                self.assertIsNotNone(rust.rustup_hash(host))

    def test_non_linux_has_no_installer(self):
        for host in ["win32", "darwin", "freebsd14", "netbsd10"]:
            with self.subTest(host=host), patch(
                "mozboot.rust.sys.platform", host
            ), patch("mozboot.rust.platform_mod.machine") as detect:
                self.assertIsNone(rust.platform())
                detect.assert_not_called()

    def test_unknown_linux_architecture_does_not_select_x86_installer(self):
        with patch("mozboot.rust.sys.platform", "linux"), patch(
            "mozboot.rust.platform_mod.machine", return_value="unsupported-architecture"
        ):
            self.assertIsNone(rust.platform())

    def test_modern_system_rust_needs_no_installation(self):
        bootstrapper = BaseBootstrapper()
        with patch.object(
            bootstrapper, "cargo_home", return_value=(Path("cargo"), Path("cargo/bin"))
        ), patch.object(
            bootstrapper, "is_rust_modern", return_value=(True, "1.100.0")
        ), patch("mozboot.base.which", return_value=None), patch.object(
            bootstrapper, "install_rust"
        ) as install, patch.object(bootstrapper, "upgrade_rust") as upgrade, patch(
            "mozboot.base.subprocess.check_output"
        ) as probe:
            bootstrapper.ensure_rust_modern()
        install.assert_not_called()
        upgrade.assert_not_called()
        probe.assert_not_called()

    def test_missing_rust_installs_native_toolchain(self):
        bootstrapper = BaseBootstrapper()
        with patch.object(
            bootstrapper, "cargo_home", return_value=(Path("cargo"), Path("cargo/bin"))
        ), patch.object(
            bootstrapper, "is_rust_modern", return_value=(False, None)
        ), patch("mozboot.base.which", return_value=None), patch.object(
            bootstrapper, "install_rust"
        ) as install, patch("mozboot.base.subprocess.check_output") as probe:
            bootstrapper.ensure_rust_modern()
        install.assert_called_once_with()
        probe.assert_not_called()

    def test_old_rust_checks_upgrade_result(self):
        for upgraded in [True, False]:
            with self.subTest(upgraded=upgraded):
                bootstrapper = BaseBootstrapper()
                with patch.object(
                    bootstrapper,
                    "cargo_home",
                    return_value=(Path("cargo"), Path("cargo/bin")),
                ), patch.object(
                    bootstrapper,
                    "is_rust_modern",
                    side_effect=[
                        (False, "1.0.0"),
                        (upgraded, "1.100.0" if upgraded else "1.0.0"),
                    ],
                ), patch(
                    "mozboot.base.which", return_value="cargo/bin/rustup"
                ), patch.object(
                    bootstrapper, "_parse_version", return_value="1.0.0"
                ), patch.object(bootstrapper, "upgrade_rust") as upgrade, patch.object(
                    bootstrapper, "install_rust"
                ) as install:
                    if upgraded:
                        bootstrapper.ensure_rust_modern()
                    else:
                        with self.assertRaises(SystemExit) as failure:
                            bootstrapper.ensure_rust_modern()
                        self.assertEqual(failure.exception.code, 1)
                upgrade.assert_called_once_with(Path("cargo/bin/rustup"))
                install.assert_not_called()

    def test_rust_path_advice_preserves_spaces(self):
        bootstrapper = BaseBootstrapper()
        with tempfile.TemporaryDirectory() as directory:
            cargo_home = Path(directory) / "cargo home"
            cargo_home.mkdir()
            cargo_bin = cargo_home / "bin"
            output = io.StringIO()
            with contextlib.redirect_stdout(output):
                bootstrapper.print_rust_path_advice("%(cmd)s", cargo_home, cargo_bin)
            self.assertEqual(
                shlex.split(output.getvalue()),
                ["export", f"PATH={cargo_bin}:$PATH"],
            )
            (cargo_home / "env").touch()
            output = io.StringIO()
            with contextlib.redirect_stdout(output):
                bootstrapper.print_rust_path_advice("%(cmd)s", cargo_home, cargo_bin)
            self.assertEqual(
                shlex.split(output.getvalue()), ["source", str(cargo_home / "env")]
            )


if __name__ == "__main__":
    main()
