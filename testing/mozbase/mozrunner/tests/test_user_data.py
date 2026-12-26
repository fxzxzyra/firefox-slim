# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL was not distributed with this
# file, You can obtain one at http://mozilla.org/MPL/2.0/.

from pathlib import Path
from unittest.mock import create_autospec

import pytest
from mozprocess import ProcessHandler
from mozrunner.base import GeckoRuntimeRunner
from mozrunner.errors import RunnerNotStartedError

USER_DIRS = ("XDG_CONFIG_HOME", "XDG_DATA_HOME", "XDG_CACHE_HOME")


@pytest.fixture
def make_runner():
    runners = []

    def create(**kwargs):
        process = create_autospec(ProcessHandler)
        process.return_value.pid = 42
        process.return_value.poll.return_value = 0
        runner = GeckoRuntimeRunner(
            binary="unused-firefox",
            process_class=process,
            explicit_cleanup=True,
            **kwargs,
        )
        runners.append(runner)
        return runner, process

    yield create
    for runner in runners:
        runner.cleanup()


def test_parent_directories_are_isolated(make_runner, tmp_path):
    parent = {key: str(tmp_path / key) for key in USER_DIRS}
    parent["XDG_RUNTIME_DIR"] = "/run/session"
    runner, process = make_runner(env=parent)
    runner.start()
    env = process.call_args.kwargs["env"]
    roots = [Path(env[key]) for key in USER_DIRS]
    assert len(set(roots)) == len(USER_DIRS)
    for key, root in zip(USER_DIRS, roots):
        assert root.is_absolute() and root.is_dir()
        assert str(root) != parent[key]
        assert root.stat().st_mode & 0o077 == 0
        assert not Path(parent[key]).exists()
    assert env["XDG_RUNTIME_DIR"] == parent["XDG_RUNTIME_DIR"]
    assert {key: parent[key] for key in USER_DIRS} == {
        key: str(tmp_path / key) for key in USER_DIRS
    }


def test_owned_directories_survive_restart_and_cleanup(make_runner):
    runner, process = make_runner()
    runner.start()
    first = {key: runner.env[key] for key in USER_DIRS}
    marker = Path(first["XDG_DATA_HOME"]) / "saved-state"
    marker.touch()
    runner.stop()
    runner.start()
    assert {key: runner.env[key] for key in USER_DIRS} == first
    assert marker.is_file()
    runner.cleanup()
    assert all(not Path(path).exists() for path in first.values())
    runner.start()
    assert all(Path(runner.env[key]).is_dir() for key in USER_DIRS)
    assert all(runner.env[key] != first[key] for key in USER_DIRS)
    assert process.call_count == 3


def test_caller_owned_directories_are_preserved(make_runner, tmp_path):
    directory = tmp_path / "user data"
    runner, _ = make_runner(user_data_dir=directory)
    runner.start()
    roots = {key: runner.env[key] for key in USER_DIRS}
    marker = Path(roots["XDG_DATA_HOME"]) / "saved-state"
    marker.touch()
    runner.cleanup()
    assert marker.is_file()
    runner.start()
    assert {key: runner.env[key] for key in USER_DIRS} == roots


def test_failed_launch_can_be_cleaned(make_runner):
    runner, process = make_runner()
    process.return_value.run.side_effect = OSError("intentional launch failure")
    with pytest.raises(RunnerNotStartedError):
        runner.start()
    roots = [Path(runner.env[key]) for key in USER_DIRS]
    runner.cleanup()
    assert all(not root.exists() for root in roots)


if __name__ == "__main__":
    import mozunit

    mozunit.main()
