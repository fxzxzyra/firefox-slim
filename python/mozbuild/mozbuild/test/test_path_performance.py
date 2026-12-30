# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL was not distributed with this
# file, You can obtain one at http://mozilla.org/MPL/2.0/.

import logging
import os
from pathlib import Path
from types import SimpleNamespace

import pytest
from mozunit import main

from mozbuild import path_performance
from mozbuild.base import MachCommandBase, MozbuildObject
from mozbuild.mozconfig import MozconfigLoadException


@pytest.fixture
def home(monkeypatch):
    monkeypatch.setattr(Path, "home", classmethod(lambda cls: cls("/home/kit")))


@pytest.fixture
def check(monkeypatch, home):
    def run(topsrcdir, state_dir=None, topobjdir=None):
        def resolve_mozconfig_topobjdir(self):
            if isinstance(topobjdir, Exception):
                raise topobjdir
            return topobjdir

        monkeypatch.setattr(
            MozbuildObject, "resolve_mozconfig_topobjdir", resolve_mozconfig_topobjdir
        )
        monkeypatch.setattr(
            path_performance,
            "get_state_dir",
            lambda: state_dir or str(Path.home() / ".mozbuild"),
        )
        monkeypatch.setattr(
            path_performance, "time", SimpleNamespace(sleep=lambda _: None)
        )
        monkeypatch.setattr(
            path_performance.check_path_performance,
            "already_checked",
            False,
            raising=False,
        )
        monkeypatch.setattr("mozbuild.telemetry.get_crowdstrike_running", lambda: True)
        monkeypatch.setenv("MACH_MAIN_PID", str(os.getpid()))
        monkeypatch.delenv("MOZ_SKIP_PATH_PERFORMANCE_CHECK", raising=False)
        monkeypatch.delenv("MOZ_AUTOMATION", raising=False)

        settings = SimpleNamespace(mach_telemetry=SimpleNamespace(is_employee=True))
        path_performance.check_path_performance(topsrcdir, settings)

    return run


def _moved(caplog):
    return [
        str(record.params["path"])
        for record in caplog.records
        if "path" in getattr(record, "params", {})
    ]


@pytest.mark.parametrize(
    "topsrcdir,warns",
    [
        ("/home/kit/firefox", False),
        ("/home/kit/firefoxes", False),
        ("/firefox", False),
        ("/mozilla-source/gecko", False),
        ("/opt/mozsrc/gecko", False),
        ("/home/kit/.gradle/gecko", False),
        ("/home/kit/.mozbuild/gecko", False),
        ("/home/kit/work/firefox", True),
        ("/home/kit/mozilla-build/gecko", True),
        ("/home/kit/src/gecko", True),
        ("/home/kit/work/gecko", True),
        ("/opt/gecko", True),
    ],
)
def test_warns_only_outside_excluded_dirs(check, caplog, topsrcdir, warns):
    with caplog.at_level(logging.WARNING, logger="mach"):
        check(topsrcdir)

    assert _moved(caplog) == ([topsrcdir] if warns else [])


@pytest.mark.parametrize(
    "topsrcdir,moved",
    [
        ("/home/kit/firefox", ["/opt/state"]),
        ("/opt/gecko", ["/opt/gecko", "/opt/state"]),
    ],
)
def test_warns_for_each_misplaced_location(check, caplog, topsrcdir, moved):
    with caplog.at_level(logging.WARNING, logger="mach"):
        check(topsrcdir, state_dir="/opt/state")

    assert _moved(caplog) == moved


@pytest.mark.parametrize(
    "topsrcdir,topobjdir,moved",
    [
        ("/home/kit/firefox", "/home/kit/obj", ["/home/kit/obj"]),
        ("/home/kit/firefox", "/home/kit/firefox/obj-ff", []),
        (
            "/home/kit/work/firefox",
            "/home/kit/work/firefox/obj-ff",
            ["/home/kit/work/firefox"],
        ),
        ("/home/kit/firefox", None, []),
        (
            "/home/kit/firefox",
            MozconfigLoadException("/home/kit/firefox/mozconfig", "bad"),
            [],
        ),
    ],
)
def test_warns_for_misplaced_topobjdir(check, caplog, topsrcdir, topobjdir, moved):
    with caplog.at_level(logging.WARNING, logger="mach"):
        check(topsrcdir, topobjdir=topobjdir)

    assert _moved(caplog) == moved


def test_shares_mozconfig_cache_with_command(monkeypatch):
    calls = []

    def get_base_mozconfig_info(*args):
        calls.append(args)
        return {"mozconfig": {"topobjdir": None}}

    monkeypatch.setattr(
        MozbuildObject, "get_base_mozconfig_info", staticmethod(get_base_mozconfig_info)
    )
    topsrcdir = Path(__file__).resolve().parents[4]

    path_performance._explicit_topobjdir(topsrcdir)
    context = SimpleNamespace(
        topdir=str(topsrcdir), cwd=str(topsrcdir), settings=None, log_manager=None
    )
    MachCommandBase(context, no_auto_log=True)

    assert len(calls) == 2
    assert calls[0] == calls[1]


@pytest.mark.parametrize(
    "category,suggested",
    [
        (path_performance.Category.TOPSRCDIR, ["firefox*", "mozilla-source", "mozsrc"]),
        (path_performance.Category.TOPOBJDIR, ["firefox*", "mozilla-source", "mozsrc"]),
        (path_performance.Category.STATE_DIR, [".mozbuild"]),
    ],
)
def test_suggested_dirs(home, category, suggested):
    assert path_performance._suggested_dirs_for(category) == [
        Path.home() / name for name in suggested
    ]


if __name__ == "__main__":
    main()
