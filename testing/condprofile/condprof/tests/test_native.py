# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL was not distributed with this
# file, You can obtain one at http://mozilla.org/MPL/2.0/.

import asyncio
import importlib.util
import io
import json
import tarfile
from contextlib import asynccontextmanager, contextmanager
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import AsyncMock, Mock, patch

import mozunit
import pytest

pytest.importorskip("arsenic")

from condprof import creator, runner, util
from condprof.desktop import DesktopEnv
from condprof.helpers import TabSwitcher, close_extra_windows


@pytest.mark.parametrize("headless", [False, True])
def test_browser_options(tmp_path, headless):
    binary = tmp_path / "firefox"
    binary.touch()
    env = DesktopEnv(str(tmp_path / "profile"), str(binary), "geckodriver", None)
    with env.get_browser():
        options = env.get_browser_args(headless, {"test.preference": True})[
            "moz:firefoxOptions"
        ]
    assert options["binary"] == str(binary)
    assert options["args"][:3] == ["--allow-downgrade", "-profile", env.profile]
    assert ("-headless" in options["args"]) == headless
    assert options["prefs"]["test.preference"] is True
    assert env.target_platform


def test_missing_browser(tmp_path):
    env = DesktopEnv(str(tmp_path), str(tmp_path / "missing"), "geckodriver", None)
    with pytest.raises(IOError):
        with env.get_browser():
            pytest.fail("Missing browser must not reach session creation")


@pytest.mark.parametrize("failure", [False, True])
def test_profile_session_lifecycle(tmp_path, failure):
    profile = tmp_path / "profile"
    profile.mkdir()
    events = []
    env = DesktopEnv(str(profile), "/firefox", "geckodriver", str(tmp_path))

    @contextmanager
    def browser():
        events.append("browser-open")
        try:
            yield
        finally:
            events.append("browser-close")

    session = SimpleNamespace(
        get_window_handles=AsyncMock(return_value=["one", "two"]),
        switch_to_window=AsyncMock(),
        _request=AsyncMock(),
    )

    @asynccontextmanager
    async def open_session(service, options):
        events.append("session-open")
        service.write("driver output")
        try:
            yield session
        finally:
            events.append("session-close")

    async def scenario(actual_session, options):
        assert actual_session is session
        assert options["platform"] == env.target_platform
        events.append("scenario")
        if failure:
            raise RuntimeError("scenario failed")
        return {"visited_url": 3}

    customization = {"name": "default", "prefs": {}}
    with patch.object(
        creator, "get_customization", return_value=customization
    ), patch.object(env, "get_browser", browser), patch.object(
        env, "get_browser_version", return_value="150.0"
    ), patch.object(
        env, "get_geckodriver", side_effect=lambda log_file: log_file
    ), patch.object(creator, "fresh_profile"), patch.object(
        creator, "get_session", open_session
    ), patch.dict(creator.scenarii, {"native-test": scenario}), patch.object(
        creator, "obfuscate_file"
    ) as obfuscate_log:
        build = creator.ProfileCreator(
            "native-test", "default", str(tmp_path), [], True, env
        )
        if failure:
            with pytest.raises(RuntimeError, match="scenario failed"):
                asyncio.run(build.run())
        else:
            # Exercise metadata generation without archive upload.
            build.archive = None
            build.tmp_dir = str(tmp_path)
            asyncio.run(build.run())
            data = json.loads((profile / "condprofile.json").read_text())
            assert data["visited_url"] == 3
            assert data["version"] == "150.0"
            assert data["platform"] == env.target_platform
            session.switch_to_window.assert_awaited_once_with("one")
            session._request.assert_awaited_once_with(url="/window", method="DELETE")
        obfuscate_log.assert_called_once_with(
            str(tmp_path / "geckodriver-native-test-default.log")
        )
    assert events == [
        "browser-open",
        "session-open",
        "scenario",
        "session-close",
        "browser-close",
    ]
    if failure:
        assert not (profile / "condprofile.json").exists()
        session.get_window_handles.assert_not_awaited()


def test_tab_rotation():
    session = SimpleNamespace(
        _request=AsyncMock(),
        get_window_handles=AsyncMock(return_value=["one", "two"]),
        switch_to_window=AsyncMock(),
    )

    async def browse():
        tabs = TabSwitcher(session, {"max_urls": 2})
        await tabs.create_windows()
        for _ in range(3):
            await tabs.switch()
        await close_extra_windows(session)

    asyncio.run(browse())
    assert session._request.await_count == 3
    assert [call.args[0] for call in session.switch_to_window.await_args_list] == [
        "one",
        "two",
        "one",
        "one",
    ]


@pytest.mark.parametrize("failures", [0, 1])
def test_run_owns_event_loop(failures):
    loops = []

    async def run_all():
        loops.append(asyncio.get_running_loop())
        return failures, []

    instance = Mock()
    instance.run_all.side_effect = run_all
    with patch.object(runner, "Runner", return_value=instance):
        for _ in range(2):
            if failures:
                with pytest.raises(Exception, match="scenario failed"):
                    runner.run("archive")
            else:
                runner.run("archive")
    assert len(loops) == 2 and loops[0] is not loops[1]
    assert all(loop.is_closed() for loop in loops)
    assert instance.save.call_count == 2


@pytest.mark.parametrize("fetch_changelog", [False, True])
def test_prepare_changelog_selection(tmp_path, fetch_changelog):
    build = runner.Runner(
        str(tmp_path),
        None,
        "geckodriver",
        None,
        True,
        True,
        False,
        fetch_changelog=fetch_changelog,
    )
    with patch.object(runner, "logger"), patch.object(
        runner.shutil, "which", return_value="/geckodriver"
    ), patch.object(runner, "read_changelog") as read:
        build.prepare("settled", "default")
    if fetch_changelog:
        read.assert_called_once_with(build._create_env().target_platform)
        assert build.changelog is read.return_value
    else:
        read.assert_not_called()
        assert build.changelog == []


def test_fetch_uses_browser_version(tmp_path):
    path = Path(__file__).parents[2] / "mach_commands.py"
    spec = importlib.util.spec_from_file_location("condprof_mach_test", path)
    commands = importlib.util.module_from_spec(spec)
    with patch("mach.registrar.Registrar.register_command_handler"):
        spec.loader.exec_module(commands)
    context = Mock()
    context.get_binary_path.return_value = "/firefox"
    with patch.object(commands, "_init"), patch(
        "condprof.util.get_version", return_value="150.0"
    ), patch("condprof.client.get_profile") as download:
        commands.fetch(
            context, str(tmp_path), "linux64", "full", "default", None, True, "try"
        )
    download.assert_called_once_with(
        str(tmp_path), "linux64", "full", "default", None, True, "try", version="150.0"
    )


@pytest.mark.parametrize("option", ["--device-name", "--archives-dir"])
def test_cli_rejects_removed_options(monkeypatch, option):
    monkeypatch.setenv("MANUAL_MACH_RUN", "1")
    from condprof.main import main

    with patch.object(runner, "run") as generate:
        with pytest.raises(SystemExit) as error:
            main(["archive", option, "unused"])
    assert error.value.code == 2
    generate.assert_not_called()


@pytest.mark.parametrize("arch", ["x86_64", "aarch64"])
def test_nightly_download_selection(arch):
    response = Mock(
        text="""<a href="firefox.dmg">macOS</a>
        <a href="firefox.linux-aarch64.tar.xz">ARM</a>
        <a href="/pub/firefox/firefox.linux-x86_64.tar.xz">x86</a>"""
    )
    expected = (
        "https://ftp.mozilla.org/pub/firefox/firefox.linux-x86_64.tar.xz"
        if arch == "x86_64"
        else util.link + "firefox.linux-aarch64.tar.xz"
    )
    with patch.object(util.platform, "machine", return_value=arch), patch.object(
        util.requests, "get", return_value=response
    ) as fetch:
        assert util.get_firefox_download_link() == expected
    response.raise_for_status.assert_called_once()
    fetch.assert_called_once_with(util.link, timeout=util.DOWNLOAD_TIMEOUT)


def test_missing_nightly_archive():
    with patch.object(
        util.requests, "get", return_value=Mock(text="<a href='firefox.dmg'>macOS</a>")
    ):
        with pytest.raises(util.ArchiveNotFound):
            util.get_firefox_download_link()


@pytest.mark.parametrize("failure", [None, "unpack", "session"])
def test_downloaded_browser_isolation(tmp_path, monkeypatch, failure):
    existing = tmp_path / "firefox"
    existing.mkdir()
    (existing / "firefox").write_text("existing browser")
    archive = tmp_path / "nightly with spaces.tar.xz"
    if failure == "unpack":
        archive.write_text("invalid archive")
    else:
        with tarfile.open(archive, "w:xz") as bundle:
            binary = tarfile.TarInfo("firefox/firefox")
            binary.mode = 0o755
            binary.size = 7
            bundle.addfile(binary, io.BytesIO(b"browser"))
    monkeypatch.chdir(tmp_path)
    monkeypatch.setattr(util.tempfile, "tempdir", str(tmp_path))
    extracted = None
    with patch.object(
        util, "get_firefox_download_link", return_value="https://example.test/nightly"
    ), patch.object(util, "download_file", return_value=str(archive)):
        if failure == "unpack":
            with pytest.raises(tarfile.ReadError):
                with util.latest_nightly():
                    pytest.fail("Invalid archive must not reach browser startup")
        elif failure == "session":
            with pytest.raises(RuntimeError, match="session failed"):
                with util.latest_nightly() as binary:
                    extracted = Path(binary)
                    assert extracted.read_bytes() == b"browser"
                    raise RuntimeError("session failed")
        else:
            with util.latest_nightly() as binary:
                extracted = Path(binary)
                assert extracted.read_bytes() == b"browser"
                assert extracted.stat().st_mode & 0o111
    assert not extracted or not extracted.exists()
    assert not list(tmp_path.glob("condprof-nightly-*"))
    assert (existing / "firefox").read_text() == "existing browser"
    assert archive.exists()


def test_explicit_browser_is_not_downloaded_or_removed(tmp_path):
    binary = tmp_path / "firefox"
    binary.write_text("browser")
    with patch.object(util, "download_file") as fetch:
        with util.latest_nightly(str(binary)) as selected:
            assert selected == str(binary)
    fetch.assert_not_called()
    assert binary.exists()


if __name__ == "__main__":
    mozunit.main()
