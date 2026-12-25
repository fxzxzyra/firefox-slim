# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL was not distributed with this
# file, You can obtain one at http://mozilla.org/MPL/2.0/.

import signal
import subprocess
import sys
from types import SimpleNamespace
from unittest.mock import Mock

import psutil
import pytest
from mozlog.structuredlog import StructuredLogger
from mozunit import main

from talos import talos_process


@pytest.fixture(autouse=True)
def setup_logger(monkeypatch):
    monkeypatch.setattr(talos_process, "LOG", StructuredLogger("talos-process"))


@pytest.fixture
def running_process():
    process = psutil.Popen(
        [sys.executable, "-c", "import sys; print('ready', flush=True); sys.stdin.read()"],
        stdin=subprocess.PIPE,
        stdout=subprocess.PIPE,
        text=True,
    )
    try:
        assert process.stdout.readline().strip() == "ready"
        yield process
    finally:
        if process.is_running():
            process.kill()
        process.wait(5)
        process.stdin.close()
        process.stdout.close()


def test_terminate_process(running_process):
    context = talos_process.ProcessContext()
    context.process = running_process
    assert context.kill_process() == -signal.SIGTERM
    assert not running_process.is_running()


def test_completed_process():
    process = psutil.Popen([sys.executable, "-c", "pass"])
    assert process.wait(5) == 0
    context = talos_process.ProcessContext()
    context.process = process
    assert context.kill_process() is None
    assert process.returncode == 0


def test_minidump_targets_browser(monkeypatch, tmp_path):
    context = talos_process.ProcessContext()
    context.process = SimpleNamespace(
        pid=123, children=lambda: [SimpleNamespace(pid=456)]
    )
    collect = Mock()
    monkeypatch.setattr(talos_process.mozcrash, "kill_and_get_minidump", collect)
    talos_process.kill_and_get_minidump(context, str(tmp_path))
    collect.assert_called_once_with(123, str(tmp_path))


if __name__ == "__main__":
    main()
