# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL was not distributed with this
# file, You can obtain one at http://mozilla.org/MPL/2.0/.
"""
Transform the partner repack task into an actual task description.
"""

import json

from mozilla_taskgraph.worker_types import get_release_config
from taskgraph.transforms.base import TransformSequence

from gecko_taskgraph.util.partners import (
    apply_partner_priority,
    check_if_partners_enabled,
    get_partner_url_config,
    get_repack_ids_by_platform,
)

transforms = TransformSequence()
transforms.add(check_if_partners_enabled)
transforms.add(apply_partner_priority)


@transforms.add
def select_repacks(config, tasks):
    for task in tasks:
        platform = task["attributes"]["build_platform"]
        repack_ids = get_repack_ids_by_platform(config, platform)
        if repack_ids:
            task["worker"].setdefault("env", {})["REPACK_IDS"] = json.dumps(repack_ids)
            yield task


@transforms.add
def populate_repack_manifests_url(config, tasks):
    for task in tasks:
        partner_url_config = get_partner_url_config(config.params, config.graph_config)

        for k in partner_url_config:
            if config.kind.startswith(k):
                task["worker"].setdefault("env", {})["REPACK_MANIFESTS_URL"] = (
                    partner_url_config[k]
                )
                break
        else:
            raise Exception("Can't find partner REPACK_MANIFESTS_URL")

        if task["worker"]["env"]["REPACK_MANIFESTS_URL"].startswith("git@"):
            task.setdefault("scopes", []).append(
                "secrets:get:project/releng/gecko/build/level-{level}/partner-github-ssh".format(
                    **config.params
                )
            )

        yield task


@transforms.add
def make_label(config, tasks):
    for task in tasks:
        task["label"] = "{}-{}".format(config.kind, task["name"])
        yield task


@transforms.add
def add_command_arguments(config, tasks):
    release_config = get_release_config(config)

    for task in tasks:
        env = task["worker"]["env"]
        env["REPACK_VERSION"] = release_config["version"]
        env["REPACK_BUILD_NUMBER"] = str(release_config["build_number"])
        # The upstream taskIds are a space-separated string of task-reference's
        # so that they resolve to the dependencies' ids.
        env["UPSTREAM_TASKIDS"] = {
            "task-reference": " ".join([
                f"<{dep}>"
                for dep in task["dependencies"]
                if "signing" in dep
            ])
        }

        yield task
