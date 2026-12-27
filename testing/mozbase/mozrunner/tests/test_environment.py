# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL was not distributed with this file,
# You can obtain one at http://mozilla.org/MPL/2.0/.

import os

import mozinfo
import pytest

from mozrunner.utils import get_application_directories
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


@pytest.fixture
def application_info(build_info, monkeypatch):
    monkeypatch.delenv("MOZ_DEVELOPER_OBJ_DIR", raising=False)
    build_info.update({
        "app_libdir_from_bindir": "../lib/firefox",
        "app_libexec_from_libdir": "../../libexec/firefox",
        "app_datadir_from_libdir": "../../share/firefox",
    })
    return build_info


@pytest.mark.parametrize(
    "prefix,libdir", [("app", "app/lib"), ("usr", "usr/lib64"), ("usr", "opt/lib")]
)
def test_configured_application_directories(tmp_path, application_info, prefix, libdir):
    binary_dir = tmp_path / prefix / "bin"
    runtime = tmp_path / libdir / "firefox"
    resources = tmp_path / prefix / "share" / "firefox"
    helpers = tmp_path / prefix / "libexec" / "firefox"
    application_info.update({
        "app_libdir_from_bindir": os.path.relpath(runtime, binary_dir),
        "app_datadir_from_libdir": os.path.relpath(resources, runtime),
        "app_libexec_from_libdir": os.path.relpath(helpers, runtime),
    })
    dirs = get_application_directories(binary_dir / "firefox", application_info)
    assert dirs.runtime == str(runtime)
    assert dirs.resources == str(resources)
    assert dirs.helpers == str(helpers)


def test_source_application_directories(application_info):
    runtime = os.path.join(application_info["topobjdir"], "dist", "bin")
    dirs = get_application_directories(os.path.join(runtime, "firefox"))
    assert dirs.runtime == runtime
    assert dirs.resources == runtime
    assert dirs.helpers == runtime


def test_application_symlink_uses_real_installation(tmp_path, application_info):
    binary = tmp_path / "app" / "bin" / "firefox"
    binary.parent.mkdir(parents=True)
    binary.touch()
    link = tmp_path / "launch"
    link.symlink_to(binary)
    dirs = get_application_directories(link, application_info)
    assert dirs.runtime == str(tmp_path / "app" / "lib" / "firefox")
    assert dirs.resources == str(tmp_path / "app" / "share" / "firefox")


def test_explicit_source_resources_keep_installed_runtime(
    tmp_path, application_info, monkeypatch
):
    objdir = tmp_path / "chosen-obj"
    monkeypatch.setenv("MOZ_DEVELOPER_OBJ_DIR", str(objdir))
    dirs = get_application_directories(tmp_path / "app" / "bin" / "firefox")
    assert dirs.runtime == str(tmp_path / "app" / "lib" / "firefox")
    assert dirs.resources == str(objdir / "dist" / "bin")
    assert dirs.helpers == str(tmp_path / "app" / "libexec" / "firefox")


def test_installed_application_requires_layout_metadata(tmp_path, build_info):
    with pytest.raises(ValueError):
        get_application_directories(tmp_path / "app" / "bin" / "firefox", build_info)


def test_relative_explicit_source_directory_is_rejected(
    tmp_path, application_info, monkeypatch
):
    monkeypatch.setenv("MOZ_DEVELOPER_OBJ_DIR", "relative-obj")
    with pytest.raises(ValueError):
        get_application_directories(tmp_path / "app" / "bin" / "firefox")


if __name__ == "__main__":
    import mozunit

    mozunit.main()
