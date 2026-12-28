# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL was not distributed with this
# file, You can obtain one at http://mozilla.org/MPL/2.0/.
"""

Support for running jobs via mozharness.  Ideally, most stuff gets run this
way, and certainly anything using mozharness should use this approach.

"""

import re
from typing import Literal, Optional, Union

from mozpack import path as mozpath
from taskgraph.util import json
from taskgraph.util.schema import Schema

from gecko_taskgraph.transforms.job import configure_taskdesc_for_run, run_job_using
from gecko_taskgraph.transforms.job.common import (
    docker_worker_add_artifacts,
    setup_secrets,
)
from gecko_taskgraph.util.attributes import get_expiration


class MozharnessRunSchema(Schema, kw_only=True):
    using: Literal["mozharness"]
    # the mozharness script used to run this task, relative to the testing/
    # directory.
    script: str
    # Additional paths to look for mozharness configs in. These should be
    # relative to the base of the source checkout
    config_paths: Optional[list[str]] = None
    # the config files required for the task, relative to
    # testing/mozharness/configs or one of the paths specified in
    # `config-paths`.
    config: list[str]
    # any additional actions to pass to the mozharness command
    actions: Optional[list[str]] = None
    # any additional options (without leading --) to be passed to mozharness
    options: Optional[list[str]] = None
    # --custom-build-variant-cfg value
    custom_build_variant_cfg: Optional[str] = None
    # Extra configuration options to pass to mozharness.
    extra_config: Optional[dict] = None
    # If not false, tooltool downloads will be enabled via relengAPIProxy
    # for either just public files, or all files.
    tooltool_downloads: Union[bool, Literal["public", "internal"]]
    # The set of secret names to which the task has access; these are prefixed
    # with `project/releng/gecko/{treeherder.kind}/level-{level}/`.  Setting
    # this will enable any worker features required and set the task's scopes
    # appropriately.  `true` here means ['*'], all secrets.
    secrets: Union[bool, list[str]]
    # If true, taskcluster proxy will be enabled; note that it may also be enabled
    # automatically e.g., for secrets support.
    taskcluster_proxy: bool
    # If false, indicate that builds should skip producing artifacts.
    keep_artifacts: bool
    # If specified, use the in-tree job script specified.
    job_script: Optional[str] = None
    requires_signed_builds: bool
    # Whether or not to use caches.
    use_caches: Optional[Union[bool, list[str]]] = None
    # How to clone the upstream repo for the checkout, either "hg" or "git"
    # (default: "git")
    clone_with: Optional[Literal["hg", "git"]] = "git"
    sparse_profile: Optional[str] = None
    # if true, perform a checkout of a comm-central based branch inside the
    # gecko checkout
    comm_checkout: bool
    # Base work directory used to set up the task.
    workdir: Optional[str] = None
    run_as_root: Optional[bool] = None

    def __post_init__(self):
        if self.tooltool_downloads is True:
            raise ValueError(
                "tooltool-downloads must be False, 'public', or 'internal'"
            )
        if self.actions:
            for action in self.actions:
                if not re.match(r"^[a-z0-9-]+$", action):
                    raise ValueError(
                        "actions must be `-` separated alphanumeric strings"
                    )
        if self.options:
            for option in self.options:
                if not re.match(r"^[a-z0-9-]+(=[^ ]+)?$", option):
                    raise ValueError(
                        "options must be `-` separated alphanumeric strings"
                        " (with optional argument)"
                    )


mozharness_defaults = {
    "tooltool-downloads": False,
    "secrets": False,
    "taskcluster-proxy": False,
    "keep-artifacts": True,
    "requires-signed-builds": False,
    "comm-checkout": False,
    "run-as-root": False,
}


@run_job_using(
    "docker-worker",
    "mozharness",
    schema=MozharnessRunSchema,
    defaults=mozharness_defaults,
)
def mozharness_on_docker_worker_setup(config, job, taskdesc):
    run = job["run"]

    worker = taskdesc["worker"] = job["worker"]

    worker.setdefault("docker-image", {"in-tree": "debian13-amd64-build"})

    worker.setdefault("artifacts", []).append({
        "name": "public/logs",
        "path": "{workdir}/logs/".format(**run),
        "type": "directory",
        "expires-after": get_expiration(config, "medium"),
    })
    worker["taskcluster-proxy"] = run.pop("taskcluster-proxy", None)
    docker_worker_add_artifacts(config, job, taskdesc)

    env = worker.setdefault("env", {})
    env.update({
        "WORKSPACE": "{workdir}/workspace".format(**run),
        "MOZHARNESS_CONFIG": " ".join(run.pop("config")),
        "MOZHARNESS_SCRIPT": run.pop("script"),
        "MH_BRANCH": config.params["project"],
        "PYTHONUNBUFFERED": "1",
    })

    worker.setdefault("required-volumes", []).append(env["WORKSPACE"])

    if "actions" in run:
        env["MOZHARNESS_ACTIONS"] = " ".join(run.pop("actions"))

    if "options" in run:
        env["MOZHARNESS_OPTIONS"] = " ".join(run.pop("options"))

    if "config-paths" in run:
        env["MOZHARNESS_CONFIG_PATHS"] = " ".join(run.pop("config-paths"))

    if "custom-build-variant-cfg" in run:
        env["MH_CUSTOM_BUILD_VARIANT_CFG"] = run.pop("custom-build-variant-cfg")

    extra_config = run.pop("extra-config", {})
    extra_config["objdir"] = "obj-build"
    env["EXTRA_MOZHARNESS_CONFIG"] = json.dumps(extra_config, sort_keys=True)

    if "job-script" in run:
        env["JOB_SCRIPT"] = run["job-script"]

    # if we're not keeping artifacts, set some env variables to empty values
    # that will cause the build process to skip copying the results to the
    # artifacts directory.  This will have no effect for operations that are
    # not builds.
    if not run.pop("keep-artifacts"):
        env["DIST_TARGET_UPLOADS"] = ""
        env["DIST_UPLOADS"] = ""

    # Retry if mozharness returns TBPL_RETRY
    worker["retry-exit-status"] = [4]

    setup_secrets(config, job, taskdesc)

    run["using"] = "run-task"
    run["command"] = mozpath.join(
        "${GECKO_PATH}",
        run.pop("job-script", "taskcluster/scripts/builder/build-linux.sh"),
    )
    run.pop("secrets")
    run.pop("requires-signed-builds")

    configure_taskdesc_for_run(config, job, taskdesc, worker["implementation"])
