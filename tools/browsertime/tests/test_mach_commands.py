# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL was not distributed with this
# file, You can obtain one at http://mozilla.org/MPL/2.0/.

import importlib.util
import os
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import Mock, patch

import mozunit
import pytest
from mach.registrar import MachRegistrar


@pytest.fixture(scope="module")
def commands():
    spec = importlib.util.spec_from_file_location(
        "browsertime_mach_commands", Path(__file__).parents[1] / "mach_commands.py"
    )
    module = importlib.util.module_from_spec(spec)
    registrar = MachRegistrar()
    registrar.register_category("testing", "Testing", "Testing")
    with patch("mach.decorators.Registrar", registrar):
        spec.loader.exec_module(module)
    return module


@pytest.fixture
def context(tmp_path):
    return SimpleNamespace(
        _mach_context=SimpleNamespace(state_dir=str(tmp_path)),
        topsrcdir=str(tmp_path / "source"),
        virtualenv_manager=SimpleNamespace(python_path="/venv/bin/python"),
        run_process=Mock(return_value=0),
        log=Mock(),
    )


def test_node_prefers_discovered_binary(commands, context, monkeypatch):
    monkeypatch.setattr(
        "mozbuild.nodeutil.find_node_executable", lambda **kwargs: ("/usr/bin/node",)
    )
    assert commands.node_path(context) == "/usr/bin/node"


def test_node_uses_cached_linux_binary(commands, context, monkeypatch):
    monkeypatch.setattr(
        "mozbuild.nodeutil.find_node_executable", lambda **kwargs: (None,)
    )
    binary = Path(context._mach_context.state_dir) / "browsertime/node-16/node/bin/node"
    binary.parent.mkdir(parents=True)
    binary.touch()
    assert commands.node_path(context) == str(binary)


@pytest.mark.parametrize("cache_exists", [False, True])
def test_node_rejects_missing_binary(commands, context, monkeypatch, cache_exists):
    monkeypatch.setattr(
        "mozbuild.nodeutil.find_node_executable", lambda **kwargs: (None,)
    )
    if cache_exists:
        (Path(context._mach_context.state_dir) / "browsertime/node-16").mkdir(
            parents=True
        )
    with pytest.raises(Exception):
        commands.node_path(context)


def test_node_launch_preserves_environment_and_arguments(
    commands, context, monkeypatch
):
    monkeypatch.setattr(commands, "node_path", lambda context: "/node/bin/node")
    monkeypatch.setenv("PATH", "/usr/local/bin:/usr/bin")
    args = ["script.js", "argument with spaces"]
    assert commands.node(context, args) == 0
    call = context.run_process.call_args
    assert call.args == (["/node/bin/node", *args],)
    env = call.kwargs["append_env"]
    assert env["PATH"].split(os.pathsep) == [
        "/node/bin",
        str(
            Path(context._mach_context.state_dir)
            / "browsertime/ffmpeg-master-latest-linux64-gpl-shared"
        ),
        "/usr/local/bin",
        "/usr/bin",
    ]
    assert env["PYTHON"] == "/venv/bin/python"
    assert call.kwargs["cwd"] == context.topsrcdir
    assert call.kwargs["pass_thru"]


@pytest.mark.parametrize("extracts_directory", [False, True])
def test_prerequisite_extraction_restores_working_directory(
    commands, context, monkeypatch, extracts_directory
):
    archive = "/cache/ffmpeg.tar.xz"
    cache = Mock()
    cache.fetch.return_value = archive
    monkeypatch.setattr(
        "mozbuild.artifact_cache.ArtifactCache", Mock(return_value=cache)
    )
    extracted = (
        Path(context._mach_context.state_dir)
        / "browsertime/ffmpeg-master-latest-linux64-gpl-shared"
    )

    def unpack(path):
        assert path == archive
        assert Path.cwd() == extracted.parent
        if extracts_directory:
            extracted.mkdir()
            (extracted / "ffmpeg").touch(mode=0o644)

    monkeypatch.setattr("mozbuild.action.tooltool.unpack_file", unpack)
    cwd = Path.cwd()
    if extracts_directory:
        commands.setup_prerequisites(context)
        assert os.access(extracted / "ffmpeg", os.X_OK)
    else:
        with pytest.raises(Exception):
            commands.setup_prerequisites(context)
    assert Path.cwd() == cwd
    cache.fetch.assert_called_once_with(commands.TOOL_FETCHES["ffmpeg"]["url"])


@pytest.mark.parametrize(
    "args, uses_local_binary",
    [
        ([], True),
        (["--browser=firefox"], True),
        (["--firefox.binaryPath=/custom/firefox"], False),
        (["--firefox.release"], False),
        (["--browser=chrome"], False),
        (["-b", "chrome"], False),
    ],
)
def test_browser_selection_keeps_explicit_binaries(
    commands, context, args, uses_local_binary
):
    context.get_binary_path = Mock(return_value="/build/bin/firefox")
    result = commands.extra_default_args(context, args)
    if uses_local_binary:
        assert result[-2:] == ["--firefox.binaryPath", "/build/bin/firefox"]
        context.get_binary_path.assert_called_once_with()
    else:
        assert "--firefox.binaryPath" not in result
        context.get_binary_path.assert_not_called()


@pytest.mark.parametrize(
    "node_valid, install_status, expected_status",
    [(False, 0, 1), (True, 0, 0), (True, 7, 7)],
)
def test_package_setup_propagates_status(
    commands, context, monkeypatch, node_valid, install_status, expected_status
):
    monkeypatch.setattr(commands, "AUTOMATION", False)
    monkeypatch.setattr(commands, "setup_prerequisites", Mock())
    monkeypatch.setattr(
        "mozbuild.nodeutil.check_node_executables_valid", lambda: node_valid
    )
    install = Mock(return_value=install_status)
    monkeypatch.setattr("mozbuild.nodeutil.package_setup", install)
    assert commands.setup_browsertime(context) == expected_status
    if node_valid:
        install.assert_called_once_with(
            commands.BROWSERTIME_ROOT,
            "browsertime",
            should_update=False,
            should_clobber=False,
            no_optional=False,
        )
    else:
        install.assert_not_called()


if __name__ == "__main__":
    mozunit.main()
