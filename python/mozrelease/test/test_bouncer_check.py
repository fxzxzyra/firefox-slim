# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL was not distributed with this
# file, You can obtain one at http://mozilla.org/MPL/2.0/.

from pathlib import Path
from unittest import mock

import mozunit
import pytest
import yaml

from mozrelease.bouncer_check import check_bouncer, check_url, get_urls, parse_args

BOUNCER_DIR = Path(__file__).parent.parent / "mozrelease" / "bouncer"


@pytest.mark.parametrize("name", ["nightly", "beta", "release", "esr", "devedition"])
def test_config_files_load(name):
    with (BOUNCER_DIR / f"firefox_{name}.yml").open(encoding="utf-8") as fh:
        config = yaml.safe_load(fh)
    assert config["products"]
    for product in config["products"].values():
        assert product["product-name"]
        assert product["platforms"]


def test_get_urls():
    config = {
        "products": {
            "installer": {
                "product-name": "Firefox-%(version)s",
                "platforms": ["linux64", "linux64-aarch64"],
            },
        },
    }
    urls = list(get_urls(config, "https://b.example/", "100.0", ["en-US", "de"]))
    assert urls == [
        "https://b.example/?product=Firefox-100.0&os=linux64&lang=en-US",
        "https://b.example/?product=Firefox-100.0&os=linux64&lang=de",
        "https://b.example/?product=Firefox-100.0&os=linux64-aarch64&lang=en-US",
        "https://b.example/?product=Firefox-100.0&os=linux64-aarch64&lang=de",
    ]


def test_parse_args_defaults():
    args = parse_args(["--config", "c.yml", "--bouncer-prefix", "https://b/"])
    assert args.locales == ["en-US", "de", "it", "zh-TW"]
    assert "download.mozilla.org" in args.cdn_urls
    args = parse_args([
        "--config",
        "c.yml",
        "--bouncer-prefix",
        "https://b/",
        "--locale",
        "he",
        "--cdn-url",
        "ftp.stage.mozaws.net",
    ])
    assert args.locales == ["he"]
    assert args.cdn_urls == ["ftp.stage.mozaws.net"]


def _session(final_url):
    response = mock.Mock()
    response.url = final_url
    response.status_code = 200
    session = mock.Mock()
    session.head.return_value = response
    return session


def test_check_url():
    cdn_urls = ["download.mozilla.org"]
    session = _session("https://download.mozilla.org/x")
    assert check_url(session, "https://b/", cdn_urls)
    session = _session("http://download.mozilla.org/x")
    assert not check_url(session, "https://b/", cdn_urls)
    session = _session("https://elsewhere.example/x")
    assert not check_url(session, "https://b/", cdn_urls)


@pytest.mark.parametrize("accepted", [True, False])
def test_check_bouncer_checks_each_product(accepted):
    config = {
        "products": {
            "installer": {
                "product-name": "Firefox-%(version)s",
                "platforms": ["linux64"],
            },
            "langpack": {
                "product-name": "Firefox-%(version)s-langpack-SSL",
                "platforms": ["linux64"],
            },
        }
    }
    args = parse_args([
        "--config",
        "c.yml",
        "--bouncer-prefix",
        "https://b/",
        "--locale",
        "de",
        "-j",
        "2",
    ])
    expected = set(get_urls(config, args.bouncer_prefix, "100.0", args.locales))
    with mock.patch("mozrelease.bouncer_check.check_url") as check:
        check.side_effect = lambda session, url, cdns: accepted or "langpack" not in url
        assert check_bouncer(config, args, "100.0") is accepted
    assert {call.args[1] for call in check.call_args_list} == expected


if __name__ == "__main__":
    mozunit.main()
