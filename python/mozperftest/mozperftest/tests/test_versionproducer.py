#!/usr/bin/env python
# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL was not distributed with this
# file, You can obtain one at http://mozilla.org/MPL/2.0/.
from unittest import mock

import mozunit

from mozperftest.environment import SYSTEM
from mozperftest.tests.support import get_running_env
from mozperftest.utils import silence


@mock.patch("mozperftest.system.setups.mozversion")
def test_versionproducer_mozversion_desktop(mocked_mozversion):
    args = {"flavor": "desktop-browser", "app": "firefox", "no-binary-setup": True}

    mach_cmd, metadata, env = get_running_env(**args)
    system = env.layers[SYSTEM]

    metadata.binary = "/path/to/binary"
    mocked_mozversion.get_version.return_value = {"application_version": "9000"}
    with system as layer, silence(system):
        layer(metadata)

    assert metadata.binary == "/path/to/binary"
    assert metadata.binary_version == "9000"


@mock.patch("mozperftest.system.setups.subprocess")
@mock.patch("mozperftest.system.setups.mozversion")
def test_versionproducer_fallback_linux(mocked_mozversion, mocked_subprocess):
    args = {"flavor": "desktop-browser", "app": "firefox", "no-binary-setup": True}

    mach_cmd, metadata, env = get_running_env(**args)
    system = env.layers[SYSTEM]

    mocked_mozversion.get_version = lambda x: Exception("")

    mocked_proc = mock.MagicMock()
    mocked_proc.stdout = "Mozilla Firefox 125.0.3"
    mocked_subprocess.run.return_value = mocked_proc

    metadata.binary = "/path/to/binary"
    with system as layer, silence(system):
        layer(metadata)

    assert metadata.binary_version == "125.0.3"


if __name__ == "__main__":
    mozunit.main()
