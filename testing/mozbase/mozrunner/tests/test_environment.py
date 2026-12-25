# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL was not distributed with this file,
# You can obtain one at http://mozilla.org/MPL/2.0/.

import os

import mozinfo
import pytest

from mozrunner.utils import test_environment as build_environment


@pytest.fixture
def build_info(monkeypatch, tmp_path):
    info = {
        "topsrcdir": str(tmp_path / "source"),
        "topobjdir": str(tmp_path / "obj"),
        "bin_suffix": "",
    }
    monkeypatch.setattr(mozinfo, "info", info)
    return info


def test_installed_runtime_ignores_unrelated_build_roots(build_info, tmp_path):
    runtime = str(tmp_path / "installed" / "lib" / "firefox")
    env = build_environment(runtime, env={"PATH": "/usr/bin"})

    assert "MOZ_DEVELOPER_OBJ_DIR" not in env
    assert "MOZ_DEVELOPER_REPO_DIR" not in env
    assert env["LD_LIBRARY_PATH"] == runtime
    assert env["PATH"] == "/usr/bin"


def test_developer_runtime_enables_source_resources(build_info):
    runtime = os.path.join(build_info["topobjdir"], "dist", "bin")
    env = build_environment(runtime, env={})

    assert env["MOZ_DEVELOPER_OBJ_DIR"] == build_info["topobjdir"]
    assert env["MOZ_DEVELOPER_REPO_DIR"] == build_info["topsrcdir"]


@pytest.mark.parametrize("developer_runtime", [False, True])
def test_explicit_developer_roots_are_preserved(
    build_info, tmp_path, developer_runtime
):
    runtime = (
        os.path.join(build_info["topobjdir"], "dist", "bin")
        if developer_runtime
        else str(tmp_path / "installed" / "lib" / "firefox")
    )
    explicit = {
        "MOZ_DEVELOPER_OBJ_DIR": str(tmp_path / "chosen-obj"),
        "MOZ_DEVELOPER_REPO_DIR": str(tmp_path / "chosen-source"),
    }
    env = build_environment(runtime, env=explicit.copy())

    for key, value in explicit.items():
        assert env[key] == value


def test_absent_build_roots_do_not_add_empty_values(monkeypatch, tmp_path):
    monkeypatch.setattr(mozinfo, "info", {"bin_suffix": ""})
    env = build_environment(str(tmp_path), env={})

    assert "MOZ_DEVELOPER_OBJ_DIR" not in env
    assert "MOZ_DEVELOPER_REPO_DIR" not in env
