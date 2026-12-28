# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL was not distributed with this
# file, You can obtain one at http://mozilla.org/MPL/2.0/.

from taskgraph.transforms.base import TransformSequence

# default worker types keyed by instance-size
LINUX_WORKER_TYPES = {
    "large-legacy": "t-linux-docker",
    "large": "t-linux-docker-amd",
    "large-noscratch": "t-linux-docker-noscratch-amd",
    "xlarge": "t-linux-docker-amd",
    "xlarge-noscratch": "t-linux-docker-noscratch-amd",
    "highcpu": "t-linux-docker-16c32gb-amd",
    "default": "t-linux-docker-noscratch-amd",
}

# linux worker types running the in-tree test docker image
LINUX_DOCKER_WORKER_TYPES = set(LINUX_WORKER_TYPES.values()) | {
    "t-linux-wayland",
    "t-linux-xlarge-wayland",
}

transforms = TransformSequence()


@transforms.add
def set_worker_type(config, tasks):
    """Set the worker type based on the test platform."""
    for task in tasks:
        if task.get("worker-type", "default") != "default":
            yield task
            continue

        test_platform = task["test-platform"]
        if not test_platform.startswith("linux"):
            raise ValueError(f"Unknown test platform {test_platform}")

        if "wayland" in test_platform:
            if task["instance-size"].startswith("xlarge"):
                task["worker-type"] = "t-linux-xlarge-wayland"
            else:
                task["worker-type"] = "t-linux-wayland"
        elif task.get("suite", "") in ["talos", "raptor"] and not task[
            "build-platform"
        ].startswith("linux64-ccov"):
            if "browsertime-network-bench" in task.get("test-name"):
                task["worker-type"] = "t-linux-netperf-2404"
            else:
                task["worker-type"] = "t-linux-talos-2404"
        else:
            task["worker-type"] = LINUX_WORKER_TYPES[task["instance-size"]]

        yield task


@transforms.add
def set_wayland_env(config, tasks):
    for task in tasks:
        if "wayland" not in task["test-platform"]:
            yield task
            continue

        env = task.setdefault("worker", {}).setdefault("env", {})
        env["MOZ_ENABLE_WAYLAND"] = "1"
        env["WAYLAND_DISPLAY"] = "wayland-0"
        env["NEED_GNOME_KEYRING"] = "true"
        yield task


@transforms.add
def set_screenshots_font_antialiasing(config, tasks):
    """The Linux test image disables font antialiasing image-wide to match
    releng's setup; mozscreenshots wants real antialiased text for its
    comparison screenshots, so opt this task back in without touching the
    other tasks sharing that image.

    The config file only exists in the in-tree Linux docker image, so only
    tasks running there can point FONTCONFIG_FILE at it: anywhere else this
    would point fontconfig at a missing file rather than merely losing
    antialiasing."""
    for task in tasks:
        if (
            task["test-name"] == "mochitest-browser-screenshots"
            and task["worker-type"] in LINUX_DOCKER_WORKER_TYPES
        ):
            env = task.setdefault("worker", {}).setdefault("env", {})
            env["FONTCONFIG_FILE"] = "/builds/worker/.fonts-aa.conf"
        yield task
