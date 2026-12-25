# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL was not distributed with this
# file, You can obtain one at http://mozilla.org/MPL/2.0/.

import json
import os
from argparse import Namespace

import mozunit
import pytest
from conftest import setup_args
from mozbuild.base import MozbuildObject
from mozprofile import Profile
from mozprofile.prefs import Preferences

here = os.path.abspath(os.path.dirname(__file__))


@pytest.fixture
def build_profile(monkeypatch, setup_test_harness, parser):
    setup_test_harness(*setup_args)
    runtests = pytest.importorskip("runtests")
    md = runtests.MochitestDesktop("plain", {"log_tbpl": "-"})
    monkeypatch.setattr(md, "fillCertificateDB", lambda *args, **kwargs: None)

    options = parser.parse_args([])
    options = vars(options)

    def inner(**kwargs):
        opts = options.copy()
        opts.update(kwargs)

        return md, md.buildProfile(Namespace(**opts))

    return inner


@pytest.fixture
def profile_data_dir():
    build = MozbuildObject.from_environment(cwd=here)
    return os.path.join(build.topsrcdir, "testing", "profiles")


def test_common_prefs_are_all_set(build_profile, profile_data_dir):
    md, result = build_profile()

    with open(os.path.join(profile_data_dir, "profiles.json")) as fh:
        base_profiles = json.load(fh)["mochitest"]

    # build the expected prefs
    expected_prefs = {}
    for profile in base_profiles:
        for name in Profile.preference_file_names:
            path = os.path.join(profile_data_dir, profile, name)
            if os.path.isfile(path):
                expected_prefs.update(Preferences.read_prefs(path))

    # read the actual prefs
    actual_prefs = {}
    for name in Profile.preference_file_names:
        path = os.path.join(md.profile.profile, name)
        if os.path.isfile(path):
            actual_prefs.update(Preferences.read_prefs(path))

    # keep this in sync with the values in MochitestDesktop.merge_base_profiles
    interpolation = {
        "server": "127.0.0.1:8888",
    }
    for k, v in expected_prefs.items():
        if isinstance(v, str):
            v = v.format(**interpolation)

        assert k in actual_prefs
        assert k and actual_prefs[k] == v


@pytest.mark.parametrize("packaged", [False, True])
@pytest.mark.parametrize("override", [False, True])
def test_http3_environment(
    monkeypatch, setup_test_harness, parser, tmp_path, packaged, override
):
    setup_test_harness(*setup_args)
    runtests = pytest.importorskip("runtests")
    md = runtests.MochitestDesktop("browser", {"log_tbpl": "-"})
    monkeypatch.setattr(
        md,
        "environment",
        lambda **kwargs: {
            "MOZ_HTTP3_SERVER_PATH": "/stale/http3server",
            "MOZ_HTTP3_CERT_DB_PATH": "/stale/certs",
        },
    )
    monkeypatch.setattr(md, "getGMPPluginPath", lambda options: None)
    md.leak_report_file = str(tmp_path / "leaks.log")

    source = tmp_path / "source"
    harness = tmp_path / "tests" / "mochitest"
    utilities = tmp_path / "test utilities"
    utilities.mkdir()
    binary = utilities / ("http3server" + runtests.mozinfo.info["bin_suffix"])
    binary.touch()
    certs = (
        harness / "http3server" / "http3serverDB"
        if packaged
        else source / "netwerk" / "test" / "http3serverDB"
    )
    certs.mkdir(parents=True)
    (certs / "cert9.db").touch()
    monkeypatch.setattr(
        runtests, "build", None if packaged else Namespace(topsrcdir=str(source))
    )
    monkeypatch.setattr(runtests, "SCRIPT_DIR", str(harness))
    monkeypatch.chdir(tmp_path)

    options = parser.parse_args([])
    options.utilityPath = os.path.relpath(utilities)
    options.environment = []
    if override:
        options.environment = [
            "MOZ_HTTP3_SERVER_PATH=/custom/http3server",
            "MOZ_HTTP3_CERT_DB_PATH=/custom/certs",
        ]
    env = md.buildBrowserEnv(options)
    assert env["MOZ_HTTP3_SERVER_PATH"] == (
        "/custom/http3server" if override else str(binary)
    )
    assert env["MOZ_HTTP3_CERT_DB_PATH"] == (
        "/custom/certs" if override else str(certs)
    )
    assert env["MOZ_TEST_UTILS_DIR"] == str(utilities)


if __name__ == "__main__":
    mozunit.main()
