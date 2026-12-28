# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL was not distributed with this
# file, You can obtain one at http://mozilla.org/MPL/2.0/.
"""
Apply different expiration dates to different artifacts based on a manifest file (artifacts.yml)
"""

import os

import yaml
from taskgraph.transforms.base import TransformSequence

from gecko_taskgraph.util.attributes import get_expiration
from gecko_taskgraph.util.workertypes import worker_type_implementation

transforms = TransformSequence()


@transforms.add
def set_artifact_expiration(config, jobs):
    """Publish short-lived build artifacts separately from the package."""
    with open(os.path.join(os.path.dirname(__file__), "artifacts.yml")) as stream:
        manifest = yaml.safe_load(stream)

    for job in jobs:
        platform = job["attributes"]["build_platform"].lower()
        worker = job.get("worker", {})
        if (
            platform.startswith("linux")
            and not any(tag in platform for tag in ("plain", "ccov", "rusttest"))
            and "artifacts" in worker
        ):
            worker.setdefault("env", {})["MOZ_ARTIFACT_PLATFORM"] = platform
            implementation, _ = worker_type_implementation(
                config.graph_config, config.params, job["worker-type"]
            )
            directory = (
                "/builds/worker/cidata" if implementation == "docker-worker" else "cidata"
            )
            for name, policy in manifest.items():
                worker["artifacts"].append({
                    "name": f"public/cidata/{name}",
                    "path": f"{directory}/{name}",
                    "type": "file",
                    "expires-after": get_expiration(config, policy=policy),
                })
        yield job
