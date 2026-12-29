# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL was not distributed with this
# file, You can obtain one at http://mozilla.org/MPL/2.0/.

import json
from pathlib import Path
from zipfile import ZipFile

import pytest
from mozlog.structuredlog import StructuredLogger
from mozprofile.addons import AddonManager
from mozprofile.prefs import Preferences
from mozunit import main

from talos.ffsetup import FFSetup


@pytest.fixture(autouse=True)
def setup_logger(monkeypatch):
    monkeypatch.setattr("talos.ffsetup.LOG", StructuredLogger("talos-profile-setup"))


@pytest.mark.parametrize(
    "webextension,installed",
    [
        (None, False),
        ("${talos}/webextensions/dummy/dummy.xpi", True),
        ("${talos}/webextensions/missing.xpi", False),
        ("${talos}/webextensions/dummy/manifest.json", False),
    ],
)
def test_profile_extensions(tmp_path, monkeypatch, webextension, installed):
    monkeypatch.setenv("MOZ_DEVELOPER_REPO_DIR", str(tmp_path))
    profile_data = tmp_path / "testing/profiles"
    profile_data.mkdir(parents=True)
    (profile_data / "profiles.json").write_text(json.dumps({"talos": []}))
    source_profile = tmp_path / "source-profile"
    source_profile.mkdir()

    addon_id = "profile-test@example.org"
    addon = tmp_path / "extension.xpi"
    with ZipFile(addon, "w") as archive:
        archive.writestr(
            "manifest.json",
            json.dumps({
                "manifest_version": 2,
                "name": "Profile test",
                "version": "1.0",
                "browser_specific_settings": {"gecko": {"id": addon_id}},
            }),
        )

    browser_config = {
        "extensions": [str(addon)],
        "webserver": "127.0.0.1:8000",
        "preferences": {"talos.test.preference": False},
    }
    test_config = {
        "profile": None,
        "profile_path": str(source_profile),
        "preferences": {"talos.test.preference": "true"},
        "webextensions": webextension,
    }
    setup = FFSetup(browser_config, test_config)
    try:
        setup._init_profile()
        addons = AddonManager(setup.profile_dir, restore=False)
        assert Path(addons.get_addon_path(addon_id)).is_file()
        optional = Path(setup.profile_dir) / "extensions/talos@mozilla.org.xpi"
        assert optional.is_file() == installed
        if installed:
            details = AddonManager.addon_details(str(optional))
            assert details["id"] == "talos@mozilla.org"
        preferences = dict(
            Preferences.read_prefs(str(Path(setup.profile_dir) / "user.js"))
        )
        assert preferences["talos.test.preference"] is True
        assert browser_config["extensions"] == [str(addon)]
    finally:
        setup.clean()
    assert not Path(setup.profile_dir).exists()


@pytest.mark.parametrize(
    "inherited,overrides,expected",
    [
        (None, {}, None),
        ("/runtime/lib", {}, "/runtime/lib"),
        (
            "/runtime/lib",
            {"LD_LIBRARY_PATH": "/configured/lib"},
            "/configured/lib",
        ),
    ],
)
def test_runtime_environment(tmp_path, monkeypatch, inherited, overrides, expected):
    monkeypatch.setenv("MOZ_DEVELOPER_OBJ_DIR", str(tmp_path))
    monkeypatch.setenv("NO_PROXY", "*")
    monkeypatch.setenv("ALL_PROXY", "http://external.invalid")
    if inherited is None:
        monkeypatch.delenv("LD_LIBRARY_PATH", raising=False)
    else:
        monkeypatch.setenv("LD_LIBRARY_PATH", inherited)
    setup = FFSetup(
        {
            "env": overrides,
            "webserver": "127.0.0.1:18765",
            "symbols_path": None,
            "browser_path": "/app/bin/firefox",
        },
        {},
    )
    try:
        setup._init_env()
        assert setup.env["http_proxy"] == "http://127.0.0.1:18765"
        assert setup.env["https_proxy"] == setup.env["http_proxy"]
        assert "NO_PROXY" not in setup.env
        assert "ALL_PROXY" not in setup.env
        assert setup.env.get("LD_LIBRARY_PATH") == expected
        assert setup.env["MOZ_DEVELOPER_OBJ_DIR"] == str(tmp_path)
    finally:
        setup.clean()


if __name__ == "__main__":
    main()
