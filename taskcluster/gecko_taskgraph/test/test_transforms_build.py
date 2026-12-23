# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL was not distributed with this
# file, You can obtain one at http://mozilla.org/MPL/2.0/.

import pytest
from mozunit import main

from gecko_taskgraph.test.conftest import FakeParameters
from gecko_taskgraph.transforms.build import disable_clang_plugins, update_channel
from gecko_taskgraph.transforms.build import use_artifact as use_artifact_transform


def opt_build():
    return {
        "name": "build-linux64/opt",
        "worker": {"env": {}},
    }


def debug_build():
    dbg_build = opt_build()
    platform, _, kind = dbg_build["name"].rpartition("/")
    assert kind == "opt"
    dbg_build["name"] = "/".join((platform, "debug"))
    return dbg_build


def run_disable_clang_plugins(run_transform):
    jobs = [
        opt_build(),
        debug_build(),
    ]
    return list(run_transform(disable_clang_plugins, jobs, kind="build"))


def test_disable_clang_plugins(run_transform):
    jobs = run_disable_clang_plugins(run_transform)
    for job in jobs:
        worker_env = job["worker"]["env"]
        if job["name"].endswith("/opt"):
            assert "DISABLE_CLANG_PLUGIN" in worker_env, job
        elif job["name"].endswith("/debug"):
            assert "DISABLE_CLANG_PLUGIN" not in worker_env, job
        else:
            assert False, "unsupported configuration for that test"


def linux_build():
    return {
        "name": "linux64/opt",
        "attributes": {},
        "index": {"job-name": "linux64-opt"},
        "treeherder": {"symbol": "B"},
        "worker": {"env": {"MOZ_AUTOMATION_PACKAGE_TESTS": "1"}},
        "use-sccache": True,
        "fetches": {
            "toolchain": [
                "linux64-clang",
                "linux64-rust",
                "linux64-rust-size",
                "linux64-node",
                "linux64-sccache",
                "sysroot-x86_64-linux-gnu",
            ],
            "fetch": ["windows-rs"],
        },
    }


@pytest.mark.parametrize("use_artifact", (True, False))
def test_use_artifact_toolchains(run_transform, use_artifact):
    params = FakeParameters({
        "try_task_config": {"use-artifact-builds": use_artifact},
    })
    [job] = run_transform(
        use_artifact_transform, [linux_build()], kind="build", params=params
    )
    if use_artifact:
        assert job["use-sccache"] is False
        assert job["fetches"]["toolchain"] == ["linux64-node"]
        assert job["fetches"]["fetch"] == []
        assert job["worker"]["env"]["USE_ARTIFACT"] == "1"
    else:
        assert job == linux_build()


@pytest.mark.parametrize("channel", ["release", None])
def test_generic_update_channel_preserves_existing_config(run_transform, channel):
    task = {
        "name": "linux64/opt",
        "attributes": {},
        "worker": {"env": {"EXISTING": "value"}},
        "run": {"update-channel": channel, "extra-config": {"existing": True}},
    }
    [result] = run_transform(
        update_channel,
        [task],
        params=FakeParameters({
            "project": "mozilla-release",
            "release_type": "release",
        }),
    )
    assert result["worker"]["env"] == {"EXISTING": "value"}
    expected = {"existing": True}
    if channel:
        expected["update_channel"] = channel
    assert result["run"]["extra-config"] == expected
    assert result["attributes"].get("update-channel") == channel


if __name__ == "__main__":
    main()
