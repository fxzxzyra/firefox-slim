# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL was not distributed with this
# file, You can obtain one at http://mozilla.org/MPL/2.0/.

import importlib.util
import shlex
from pathlib import Path

import pytest
from mozunit import main
from taskgraph.util.schema import SchemaValidationError

from gecko_taskgraph.transforms import job  # noqa: F401
from gecko_taskgraph.transforms.fetch import configure_fetch

REVISION = "b0fd1b23dcb06bb68b5d60d18c7b1524c65a94af"


def configure_git_fetch(fetch_mode=None):
    fetch = {
        "type": "git",
        "repo": "https://huggingface.co/Mozilla/smart-tab-topic",
        "revision": REVISION,
        "path-prefix": "onnx-models/Mozilla/smart-tab-topic/main",
    }
    if fetch_mode is not None:
        fetch["fetch-mode"] = fetch_mode
    return configure_fetch(None, "git", "smart-tab-topic", fetch)


def test_git_fetch_without_fetch_mode_uses_clone_command():
    result = configure_git_fetch()

    assert "--fetch-mode" not in result["command"]
    assert not any(data.startswith("fetch-mode=") for data in result["digest_data"])


def test_git_fetch_clone_mode_is_passed_to_fetch_content():
    result = configure_git_fetch("clone")

    assert result["command"][-2:] == ["--fetch-mode", "clone"]


def test_git_fetch_fetch_mode_is_passed_to_fetch_content():
    result = configure_git_fetch("fetch")

    assert result["command"][-2:] == ["--fetch-mode", "fetch"]


@pytest.mark.parametrize("fetch_mode", ["clone", "fetch"])
def test_git_fetch_mode_keeps_default_digest(fetch_mode):
    mode_digest = configure_git_fetch(fetch_mode)["digest_data"]

    assert mode_digest == configure_git_fetch()["digest_data"]


def test_git_fetch_rejects_unknown_fetch_mode():
    with pytest.raises(SchemaValidationError):
        configure_git_fetch("bogus")


@pytest.mark.parametrize("channel", ["Canary", "Stable", "Beta"])
@pytest.mark.parametrize("backup,version", [(False, ""), (True, ""), (True, "141")])
def test_cft_fetch_channel_and_backup_arguments(channel, backup, version):
    result = configure_fetch(
        None,
        "cft-chromedriver-fetch",
        "driver",
        {
            "type": "cft-chromedriver-fetch",
            "script": "/builds/worker/bin/fetch-cft-chromedriver.py",
            "artifact-name": "driver.tar.bz2",
            "channel": channel,
            "backup": backup,
            "version": version,
        },
    )
    command = shlex.split(result["command"][-1])
    args = command[command.index("/builds/worker/bin/fetch-cft-chromedriver.py") + 1 :]
    expected = ["--channel", channel]
    if backup:
        expected.append("--backup")
        if version:
            expected.extend(["--version", version])
    assert args == expected
    assert result["artifact_name"] == "driver.tar.bz2"


@pytest.fixture
def cft_downloader():
    script = (
        Path(__file__).resolve().parents[2] / "scripts/misc/fetch-cft-chromedriver.py"
    )
    spec = importlib.util.spec_from_file_location("cft_downloader", script)
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


def test_cft_downloader_selects_linux_driver(cft_downloader):
    data = {
        "channels": {
            "Stable": {
                "downloads": {
                    "chromedriver": [
                        {
                            "platform": "win64",
                            "url": "https://example.invalid/windows.zip",
                        },
                        {
                            "platform": "linux64",
                            "url": "https://example.invalid/linux.zip",
                        },
                    ]
                }
            }
        }
    }
    assert (
        cft_downloader.get_cd_url(data, "Stable") == "https://example.invalid/linux.zip"
    )
    data["channels"]["Stable"]["downloads"]["chromedriver"].pop()
    with pytest.raises(Exception):
        cft_downloader.get_cd_url(data, "Stable")


@pytest.mark.parametrize("version,expected", [("", "140"), ("139", "139")])
def test_cft_backup_uses_requested_or_previous_milestone(
    cft_downloader, monkeypatch, version, expected
):
    def milestone_metadata(endpoint):
        assert endpoint == cft_downloader.MILESTONE_CFT_JSON
        return {
            "milestones": {
                expected: {
                    "revision": "12345",
                    "version": expected + ".0.1.2",
                    "downloads": {
                        "chromedriver": [
                            {
                                "platform": "mac-arm64",
                                "url": "https://example.invalid/mac.zip",
                            },
                            {
                                "platform": "linux64",
                                "url": "https://example.invalid/linux.zip",
                            },
                        ]
                    },
                }
            }
        }

    monkeypatch.setattr(cft_downloader, "get_cft_metadata", milestone_metadata)
    assert cft_downloader.get_backup_chromedriver(
        version, {"channels": {"Stable": {"version": "141.0.1.2"}}}
    ) == ("https://example.invalid/linux.zip", "12345", expected)


if __name__ == "__main__":
    main()
