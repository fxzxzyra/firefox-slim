# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL was not distributed with this
# file, You can obtain one at http://mozilla.org/MPL/2.0/.

import importlib.util
import json
import unittest
from pathlib import Path
from types import SimpleNamespace
from unittest import mock

from mozunit import main

ROOT = Path(__file__).resolve().parents[4]
spec = importlib.util.spec_from_file_location(
    "appservices_rust_runner",
    ROOT / "services/application-services/automation/tests.py",
)
runner = importlib.util.module_from_spec(spec)
spec.loader.exec_module(runner)


def package(name, directory, features=None):
    return {
        "name": name,
        "manifest_path": str(ROOT / directory / "Cargo.toml"),
        "features": features or {},
    }


class TestApplicationServicesRustRunner(unittest.TestCase):
    def test_changes_select_workspace_package_from_git_root(self):
        component = "services/application-services/components/search"
        packages = [
            package("search", component),
            package("search-extra", component + "-extra"),
            package(
                "webext-storage",
                "services/application-services/components/webext-storage",
            ),
        ]
        for changed, expected in [
            (component + "/src/lib.rs\n", ["search"]),
            (component + "-extra/src/lib.rs\n", ["search-extra"]),
            ("browser/base/content/browser.js\n", []),
            ("", []),
        ]:
            with self.subTest(changed=changed), mock.patch.object(
                runner,
                "get_output",
                side_effect=[
                    "base-revision\n",
                    changed,
                    json.dumps({"packages": packages}),
                ],
            ):
                changes = runner.BranchChanges("origin/main")
                selected = list(
                    runner.calc_rust_items(changes, default_features_only=True)
                )
                self.assertEqual([pkg.name for pkg, _ in selected], expected)

    def test_test_and_clippy_commands_preserve_feature_selection(self):
        packages = [
            runner.RustPackage(
                package("search", "services/application-services/components/search")
            ),
            runner.RustPackage(
                package(
                    "filter_adult",
                    "services/application-services/components/filter_adult",
                )
            ),
        ]
        for features, flags in [
            (runner.RustFeatures.DEFAULT, []),
            (runner.RustFeatures.ALL, ["--all-features"]),
            (runner.RustFeatures.NONE, ["--no-default-features"]),
        ]:
            for invoke, command, suffix in [
                (runner.run_rust_tests, ["cargo", "test"], []),
                (
                    runner.run_clippy,
                    ["cargo", "clippy", "--all-targets"],
                    ["--", "-D", "warnings"],
                ),
            ]:
                with self.subTest(
                    features=features, command=command
                ), mock.patch.object(runner, "run_command") as run:
                    invoke(packages, features)
                    run.assert_called_once_with(
                        command
                        + ["-p", "search", "-p", "filter_adult"]
                        + flags
                        + suffix
                    )

    def test_workspace_clippy_keeps_all_feature_groups(self):
        metadata = {
            "packages": [
                package(
                    "search",
                    "services/application-services/components/search",
                    {"default": ["remote-settings"], "remote-settings": []},
                )
            ]
        }
        with mock.patch.object(runner, "print_rust_environment"), mock.patch.object(
            runner, "get_output", return_value=json.dumps(metadata)
        ), mock.patch.object(runner, "run_command") as run:
            for step in runner.calc_steps(SimpleNamespace(mode="rust-clippy")):
                step.run()
        self.assertEqual(
            run.call_args_list,
            [
                mock.call([
                    "cargo",
                    "clippy",
                    "--all-targets",
                    "-p",
                    "search",
                    *flags,
                    "--",
                    "-D",
                    "warnings",
                ])
                for flags in [[], ["--all-features"], ["--no-default-features"]]
            ],
        )

    def test_format_check_does_not_modify_workspace(self):
        with mock.patch.object(runner, "run_command") as run:
            runner.cargo_fmt()
        run.assert_called_once_with(["cargo", "fmt", "--all", "--", "--check"])


if __name__ == "__main__":
    main()
