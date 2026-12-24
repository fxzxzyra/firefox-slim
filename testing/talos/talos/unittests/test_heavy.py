# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL was not distributed with this
# file, You can obtain one at http://mozilla.org/MPL/2.0/.

import io
import os
import tarfile
import time
from email.utils import formatdate
from pathlib import Path
from unittest.mock import Mock

import pytest
import requests
from mozlog.structuredlog import StructuredLogger
from mozunit import main

from talos import heavy


@pytest.fixture
def profile_download(monkeypatch):
    payload = b'user_pref("talos.test.profile", true);'
    archive = io.BytesIO()
    with tarfile.open(fileobj=archive, mode="w:gz") as tar:
        entry = tarfile.TarInfo("prefs.js")
        entry.size = len(payload)
        tar.addfile(entry, io.BytesIO(payload))
    data = archive.getvalue()
    response = requests.Response()
    response.status_code = 200
    response.headers["content-length"] = str(len(data))
    response.raw = io.BytesIO(data)
    get = Mock(return_value=response)
    head_response = requests.Response()
    head_response.status_code = 200
    head_response.headers["Last-Modified"] = formatdate(time.time(), usegmt=True)
    monkeypatch.setattr(heavy.requests, "head", Mock(return_value=head_response))
    monkeypatch.setattr(heavy.requests.Session, "get", get)
    monkeypatch.setattr(heavy, "LOG", StructuredLogger("talos-profile-download"))
    return get, payload, response


@pytest.mark.parametrize(
    "cache_home,explicit",
    [
        (None, False),
        ("", False),
        ("relative-cache", False),
        ("custom-cache", False),
        ("custom-cache", True),
    ],
)
def test_download_profile_cache(
    tmp_path, monkeypatch, profile_download, cache_home, explicit
):
    home = tmp_path / "home"
    home.mkdir()
    expanduser = os.path.expanduser
    monkeypatch.setattr(
        os.path,
        "expanduser",
        lambda path: str(home) if path == "~" else expanduser(path),
    )
    monkeypatch.setenv("MOZ_LEGACY_HOME", "1")
    monkeypatch.setenv("XDG_CONFIG_HOME", str(tmp_path / "config"))
    if cache_home is None:
        monkeypatch.delenv("XDG_CACHE_HOME", raising=False)
    else:
        if cache_home == "custom-cache":
            cache_home = str(tmp_path / cache_home)
        monkeypatch.setenv("XDG_CACHE_HOME", cache_home)

    legacy = home / ".mozilla/profiles/test-profile"
    legacy.mkdir(parents=True)
    (legacy / "prefs.js").write_bytes(b"legacy-profile")
    profiles_dir = tmp_path / "explicit-profiles" if explicit else None
    cache_root = (
        Path(cache_home)
        if cache_home and Path(cache_home).is_absolute()
        else home / ".cache"
    )
    expected = (profiles_dir or cache_root / "firefox/talos/profiles") / "test-profile"
    get, payload, _ = profile_download

    target = heavy.download_profile("test-profile", profiles_dir=profiles_dir)
    assert Path(target) == expected
    assert (expected / "prefs.js").read_bytes() == payload
    assert (legacy / "prefs.js").read_bytes() == b"legacy-profile"
    assert not (tmp_path / "config").exists()
    assert heavy.download_profile("test-profile", profiles_dir=profiles_dir) == target
    get.assert_called_once_with(heavy.TC_LINK % "test-profile", stream=True, timeout=20)


def test_download_profile_http_error(tmp_path, profile_download):
    _, _, response = profile_download
    response.status_code = 503
    target = tmp_path / "test-profile"
    with pytest.raises(requests.HTTPError):
        heavy.download_profile("test-profile", profiles_dir=tmp_path)
    assert not target.exists()


if __name__ == "__main__":
    main()
