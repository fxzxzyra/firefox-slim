# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL was not distributed with this
# file, You can obtain one at http://mozilla.org/MPL/2.0/.

import signal
import sys
from subprocess import PIPE, Popen

import mozcrash
import pytest


def test_minidump_request_signals_process():
    code = (
        "import signal, sys; "
        "signal.signal(signal.SIGABRT, lambda *_: sys.exit(23)); "
        "print('ready', flush=True); sys.stdin.read()"
    )
    with Popen(
        [sys.executable, "-c", code],
        stdin=PIPE,
        stdout=PIPE,
        text=True,
    ) as process:
        try:
            assert process.stdout.readline().strip() == "ready"
            mozcrash.kill_and_get_minidump(process.pid)
            process.communicate(timeout=5)
            assert process.returncode == 23
        finally:
            if process.poll() is None:
                process.kill()
                process.wait()


def test_minidump_request_propagates_signal_failure(monkeypatch):
    def denied(pid, sig):
        assert (pid, sig) == (123, signal.SIGABRT)
        raise PermissionError("permission denied")

    monkeypatch.setattr("mozcrash.mozcrash.os.kill", denied)
    with pytest.raises(PermissionError):
        mozcrash.kill_and_get_minidump(123)


@pytest.mark.parametrize("data_home", ["", "relative", "absolute"])
@pytest.mark.parametrize("flatpak", [False, True])
def test_cleanup_pending_preserves_report_history(
    monkeypatch, tmp_path, data_home, flatpak
):
    home = tmp_path / "home"
    monkeypatch.setenv("HOME", str(home))
    monkeypatch.setenv("FLATPAK_ID", "org.mozilla.firefox" if flatpak else "")
    monkeypatch.setenv(
        "XDG_DATA_HOME", str(tmp_path / "data") if data_home == "absolute" else data_home
    )
    root = tmp_path / "data" if data_home == "absolute" else home / ".local/share"
    if not flatpak:
        root /= "firefox"
    reports = root / "Crash Reports"
    pending = reports / "pending"
    pending.mkdir(parents=True)
    (pending / "test.dmp").write_bytes(b"pending report")
    submitted = reports / "submitted"
    submitted.mkdir()
    history = submitted / "report.txt"
    history.write_text("submitted report")
    settings = reports / "crashreporter.ini"
    settings.write_text("settings")
    old_layout = home / ".mozilla/firefox/Crash Reports/pending"
    old_layout.mkdir(parents=True)
    old_report = old_layout / "old.dmp"
    old_report.write_bytes(b"old report")

    mozcrash.cleanup_pending_crash_reports()
    mozcrash.cleanup_pending_crash_reports()

    assert not pending.exists()
    assert history.read_text() == "submitted report"
    assert settings.read_text() == "settings"
    assert old_report.read_bytes() == b"old report"


if __name__ == "__main__":
    import mozunit

    mozunit.main()
