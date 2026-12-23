# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL was not distributed with this
# file, You can obtain one at http://mozilla.org/MPL/2.0/.

import json
from types import SimpleNamespace

import pytest
from mozunit import main

from gecko_taskgraph.transforms import bouncer_submission as bouncer
from gecko_taskgraph.transforms import job as job_registration  # noqa: F401


@pytest.mark.parametrize("product", ["firefox", "devedition"])
@pytest.mark.parametrize(
    "platform,ftp_platform",
    [
        ("linux64", "linux-x86_64"),
        ("linux64-aarch64", "linux-aarch64"),
    ],
)
@pytest.mark.parametrize("project", ["mozilla-release", "mozilla-esr140"])
@pytest.mark.parametrize("with_history", [False, True])
def test_installer_and_langpack_entries(
    monkeypatch, product, platform, ftp_platform, project, with_history
):
    monkeypatch.setenv(
        "PARTIAL_UPDATES",
        json.dumps({
            "158.0": {"buildNumber": 2},
        })
        if with_history
        else "",
    )
    config = SimpleNamespace(
        params={
            "project": project,
            "version": "159.0",
            "app_version": "159.0",
            "next_version": "160.0",
            "build_number": 1,
        }
    )
    products = ["installer", "installer-ssl"]
    if product == "firefox":
        products.append("langpack")
    result = bouncer.craft_bouncer_entries(
        config,
        {
            "shipping-product": product,
            "bouncer-products": products,
            "bouncer-platforms": [platform],
        },
    )
    base = f"/{product}/releases/159.0/{ftp_platform}"
    installer = f"{base}/:lang/firefox-159.0.tar.xz"
    expected = {
        f"{product.capitalize()}-159.0": {
            "options": {"add_locales": True, "ssl_only": "-esr" in project},
            "paths_per_bouncer_platform": {platform: installer},
        },
        f"{product.capitalize()}-159.0-SSL": {
            "options": {"add_locales": True, "ssl_only": True},
            "paths_per_bouncer_platform": {platform: installer},
        },
    }
    if product == "firefox":
        expected["Firefox-159.0-langpack-SSL"] = {
            "options": {"add_locales": True, "ssl_only": True},
            "paths_per_bouncer_platform": {platform: f"{base}/xpi/:lang.xpi"},
        }
    assert result == expected


if __name__ == "__main__":
    main()
