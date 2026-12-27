# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL was not distributed with this file,
# You can obtain one at http://mozilla.org/MPL/2.0/.

import json
import shutil
from pathlib import Path
from unittest.mock import Mock

import mozunit
from mozfile import load_source
import pytest
from scripts.desktop_unittest import DesktopUnittest


@pytest.fixture
def harness(tmp_path, monkeypatch):
    monkeypatch.delenv("MOZ_DEVELOPER_OBJ_DIR", raising=False)
    tests = tmp_path / "tests"
    tests.mkdir()
    (tests / "mozinfo.json").write_text(
        json.dumps({
            "app_libdir_from_bindir": "../lib64/firefox",
            "app_datadir_from_libdir": "../../share/firefox",
            "app_libexec_from_libdir": "../../libexec/firefox",
        })
    )
    runner = DesktopUnittest.__new__(DesktopUnittest)
    runner.binary_path = str(tmp_path / "app" / "bin" / "firefox")
    runner.application_directories = None
    runner.activate_virtualenv = Mock()
    runner.info = Mock()
    runner.config = {
        "xpcshell_name": "xpcshell",
        "plugin_container_name": "plugin-container",
        "http3server_name": "http3server",
    }
    dirs = {
        "abs_test_install_dir": str(tests),
        "abs_test_bin_dir": str(tests / "bin"),
        "abs_test_bin_components_dir": str(tests / "bin" / "components"),
        "abs_test_bin_plugins_dir": str(tests / "bin" / "plugins"),
        "abs_test_extensions_dir": str(tests / "extensions"),
        "abs_gtest_dir": str(tests / "gtest"),
        "abs_cppunittest_dir": str(tests / "cppunittest"),
    }
    for directory in dirs.values():
        Path(directory).mkdir(parents=True, exist_ok=True)
    runner.query_abs_dirs = Mock(return_value=dirs)
    runner.mkdir_p = lambda path: Path(path).mkdir(parents=True, exist_ok=True)
    runner.copytree = lambda src, dst, **kwargs: shutil.copytree(
        src, dst, dirs_exist_ok=True
    )
    runner.move = shutil.move
    for path in ("lib64/firefox", "libexec/firefox", "share/firefox"):
        (tmp_path / "app" / path).mkdir(parents=True)
    return runner


def write_file(path, text):
    path = Path(path)
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(text)


def test_xpcshell_staging_uses_configured_owners(harness):
    dirs = harness.query_abs_dirs()
    source = Path(dirs["abs_test_bin_dir"])
    for name in ("xpcshell", "plugin-container", "http3server"):
        write_file(source / name, name)
    write_file(source / "components" / "test.js", "component")
    write_file(Path(dirs["abs_test_extensions_dir"]) / "test.xpi", "extension")
    harness._stage_xpcshell(["xpcshell"])
    application = harness.query_application_directories()
    assert (Path(application.runtime) / "xpcshell").read_text() == "xpcshell"
    assert (Path(application.runtime) / "http3server").read_text() == "http3server"
    assert (
        Path(application.helpers) / "plugin-container"
    ).read_text() == "plugin-container"
    assert not (Path(application.runtime) / "plugin-container").exists()
    assert (
        Path(application.resources) / "components" / "test.js"
    ).read_text() == "component"
    assert (
        Path(application.resources) / "extensions" / "test.xpi"
    ).read_text() == "extension"
    harness.activate_virtualenv.assert_called_once()


def test_optional_http3server_may_be_absent(harness):
    source = Path(harness.query_abs_dirs()["abs_test_bin_dir"])
    for name in ("xpcshell", "plugin-container"):
        write_file(source / name, name)
    harness._stage_xpcshell(["xpcshell"])
    assert not (Path(harness.query_abs_app_dir()) / "http3server").exists()


def test_missing_required_test_binary_is_reported(harness):
    with pytest.raises(OSError):
        harness._stage_xpcshell(["xpcshell"])


def test_gtest_libraries_stay_with_runtime(harness):
    dirs = harness.query_abs_dirs()
    write_file(Path(dirs["abs_gtest_dir"]) / "gtest_bin" / "libxul.so", "test-library")
    write_file(Path(dirs["abs_gtest_dir"]) / "dependentlibs.list.gtest", "dependency-list")
    write_file(Path(dirs["abs_test_bin_plugins_dir"]) / "gmp-fake" / "1.0" / "plugin", "gmp")
    harness._stage_gtest(["gtest"])
    runtime = Path(harness.query_abs_app_dir())
    resources = Path(harness.query_abs_res_dir())
    assert (runtime / "libxul.so").read_text() == "test-library"
    assert (runtime / "dependentlibs.list.gtest").read_text() == "dependency-list"
    assert (runtime / "gmp-fake" / "1.0" / "plugin").read_text() == "gmp"
    assert not (resources / "libxul.so").exists()
    assert not (resources / "dependentlibs.list.gtest").exists()


def test_cppunittest_data_uses_resource_directory(harness):
    source = Path(harness.query_abs_dirs()["abs_cppunittest_dir"])
    write_file(source / "test.js", "script")
    write_file(source / "test.manifest", "manifest")
    harness._stage_cppunittest(["cppunittest"])
    assert (Path(harness.query_abs_res_dir()) / "test.js").read_text() == "script"
    assert (Path(harness.query_abs_res_dir()) / "test.manifest").read_text() == "manifest"


def test_build_tree_directories_use_dist_bin(harness, tmp_path):
    objdir = tmp_path / "obj"
    harness.binary_path = str(objdir / "dist" / "bin" / "firefox")
    metadata = Path(harness.query_abs_dirs()["abs_test_install_dir"]) / "mozinfo.json"
    metadata.write_text(json.dumps({"topobjdir": str(objdir)}))
    directories = harness.query_application_directories()
    assert directories.runtime == str(objdir / "dist" / "bin")
    assert directories.resources == directories.runtime
    assert directories.helpers == directories.runtime


def test_developer_resources_preserve_native_directories(harness, tmp_path, monkeypatch):
    developer = tmp_path / "developer" / "dist" / "bin"
    developer.mkdir(parents=True)
    monkeypatch.setenv("MOZ_DEVELOPER_OBJ_DIR", str(developer.parent.parent))
    source = Path(harness.query_abs_dirs()["abs_test_bin_dir"])
    for name in ("xpcshell", "plugin-container"):
        write_file(source / name, name)
    write_file(source / "components" / "test.js", "component")
    harness._stage_xpcshell(["xpcshell"])
    directories = harness.query_application_directories()
    assert (developer / "components" / "test.js").read_text() == "component"
    assert (Path(directories.runtime) / "xpcshell").read_text() == "xpcshell"
    assert (Path(directories.helpers) / "plugin-container").exists()
    assert not (developer / "xpcshell").exists()


def test_missing_install_metadata_is_rejected(harness):
    metadata = Path(harness.query_abs_dirs()["abs_test_install_dir"]) / "mozinfo.json"
    metadata.write_text("{}")
    with pytest.raises(ValueError):
        harness.query_application_directories()


def test_linux_xpcshell_options_reach_the_harness(harness):
    testing = Path(__file__).resolve().parents[2]
    configuration = load_source(
        "desktop_linux_config",
        str(testing / "mozharness" / "configs" / "unittests" / "linux_unittest.py"),
    ).config
    commandline = load_source(
        "desktop_xpcshell_commandline",
        str(testing / "xpcshell" / "xpcshellcommandline.py"),
    )
    values = {
        "abs_app_dir": harness.query_abs_app_dir(),
        "abs_res_dir": harness.query_abs_res_dir(),
        "symbols_path": "symbols",
        "error_summary_file": str(
            Path(harness.query_abs_dirs()["abs_test_install_dir"]) / "errors.log"
        ),
    }
    options = [
        option % values
        for option in configuration["suite_definitions"]["xpcshell"]["options"]
    ]
    args = commandline.parser_desktop().parse_args(options)
    assert args.xrePath == harness.query_application_directories().runtime
    assert args.appPath == harness.query_application_directories().resources


if __name__ == "__main__":
    mozunit.main()
