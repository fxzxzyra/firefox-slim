# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL was not distributed with this
# file, You can obtain one at http://mozilla.org/MPL/2.0/.
"""
Transform the partner repack task into an actual task description.
"""

from mozilla_taskgraph.worker_types import get_release_config
from taskgraph.transforms.base import TransformSequence

from gecko_taskgraph.util.partners import (
    apply_partner_priority,
    check_if_partners_enabled,
    get_partner_config_by_kind,
    get_partner_url_config,
    get_repack_ids_by_platform,
)

transforms = TransformSequence()
transforms.add(check_if_partners_enabled)
transforms.add(apply_partner_priority)


@transforms.add
def skip_unnecessary_platforms(config, tasks):
    for task in tasks:
        platform = task["attributes"]["build_platform"]
        if not get_repack_ids_by_platform(config, platform):
            continue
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

    # staging releases - pass reduced set of locales to the repacking script
    all_locales = set()
    partner_config = get_partner_config_by_kind(config, config.kind)
    for partner in partner_config.values():
        for sub_partner in partner.values():
            all_locales.update(sub_partner.get("locales", []))

    for task in tasks:
        if not task["attributes"]["build_platform"].endswith("-shippable"):
            raise Exception(
                "Unexpected partner repack platform: {}".format(
                    task["attributes"]["build_platform"],
                ),
            )
        platform = task["attributes"]["build_platform"].partition("-shippable")[0]
        env = task["worker"]["env"]
        env["REPACK_VERSION"] = release_config["version"]
        env["REPACK_BUILD_NUMBER"] = str(release_config["build_number"])
        env["REPACK_PLATFORM"] = platform
        if task["extra"]["limit-locales"]:
            env["REPACK_LIMIT_LOCALES"] = " ".join(sorted(all_locales))
        if config.params["release_partners"]:
            env["REPACK_PARTNERS"] = " ".join(config.params["release_partners"])

        # The upstream taskIds are a space-separated string of task-reference's
        # so that they resolve to the dependencies' ids.
        env["UPSTREAM_TASKIDS"] = {
            "task-reference": " ".join([
                f"<{dep}>"
                for dep in task["dependencies"]
                if "signing" in dep
            ])
        }

        # Forward the release type for bouncer product construction
        env["RELEASE_TYPE"] = config.params["release_type"]

        yield task
