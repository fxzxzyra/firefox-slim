# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL was not distributed with this
# file, You can obtain one at http://mozilla.org/MPL/2.0/.
import signal
from types import SimpleNamespace
from unittest.mock import Mock, patch

import mozunit
import pytest

from mozperftest.environment import MachEnvironment
from mozperftest.system.proxy import ProxyRunner
from mozperftest.system.setups import DesktopVersionProducer


@pytest.mark.parametrize("app", ["firefox", "chrome"])
def test_native_version_from_application(app):
    producer = DesktopVersionProducer(app, Mock())
    with patch(
        "mozperftest.system.setups.mozversion.get_version",
        return_value={"application_version": "150.0"},
    ), patch("mozperftest.system.setups.subprocess.run") as process:
        assert producer.get_binary_version("/browser") == "150.0"
    process.assert_not_called()


def test_native_version_from_command():
    producer = DesktopVersionProducer("firefox", Mock())
    with patch(
        "mozperftest.system.setups.mozversion.get_version", side_effect=ValueError
    ), patch(
        "mozperftest.system.setups.subprocess.run",
        return_value=SimpleNamespace(stdout="Mozilla Firefox 150.0\n"),
    ) as process:
        assert producer.get_binary_version("/browser") == "150.0"
    process.assert_called_once_with(
        ["/browser", "--version"],
        check=True,
        timeout=10,
        capture_output=True,
        text=True,
    )


@pytest.mark.parametrize("app", ["firefox", "chrome"])
def test_selected_binary_reaches_version_producer(app):
    env = MachEnvironment(
        Mock(),
        flavor="desktop-browser",
        app=app,
        binary="/browser",
        no_browsertime=True,
    )
    metadata = SimpleNamespace(binary=None, binary_version=None)
    with patch(
        "mozperftest.system.setups.mozversion.get_version",
        return_value={"application_version": "150.0"},
    ):
        env.get_layer("binary-setup").run(metadata)
        env.get_layer("version-producer").run(metadata)
    assert metadata.binary == "/browser"
    assert metadata.binary_version == "150.0"


@pytest.mark.parametrize("initial_status", [None, 0, 1])
def test_proxy_process_cleanup(initial_status):
    runner = ProxyRunner(Mock(), Mock())
    process = Mock(pid=1234)
    process.wait.side_effect = [initial_status, 0]
    runner.proxy = process
    temporary_directory = Mock()
    runner.tmpdir = temporary_directory
    with patch("mozperftest.system.proxy.os.kill") as kill:
        if initial_status == 1:
            with pytest.raises(ValueError):
                runner.teardown()
        else:
            runner.teardown()
    if initial_status is None:
        kill.assert_called_once_with(1234, signal.SIGINT)
        assert process.wait.call_count == 2
    else:
        kill.assert_not_called()
    temporary_directory.cleanup.assert_called_once()
    assert runner.proxy is None
    assert runner.tmpdir is None


if __name__ == "__main__":
    mozunit.main()
