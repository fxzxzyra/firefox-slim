# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL was not distributed with this
# file, You can obtain one at http://mozilla.org/MPL/2.0/.
"""
Transform the beetmover task into an actual task description.
"""

from typing import Optional

from mozilla_taskgraph.util.attributes import copy_attributes_from_dependent_job
from taskgraph.transforms.base import TransformSequence
from taskgraph.util.copy import deepcopy
from taskgraph.util.dependencies import get_primary_dependency
from taskgraph.util.schema import Schema
from taskgraph.util.treeherder import (
    inherit_treeherder_from_dep,
    join_symbol,
    replace_group,
)

from gecko_taskgraph.transforms.beetmover import craft_release_properties
from gecko_taskgraph.transforms.task import TaskDescriptionSchema
from gecko_taskgraph.util.dependencies import skip_only_or_not
from gecko_taskgraph.util.scriptworker import (
    generate_beetmover_artifact_map,
    generate_beetmover_upstream_artifacts,
    get_beetmover_action_scope,
    get_beetmover_bucket_scope,
)

from_signed_builds = TransformSequence()


def _package_identity(task):
    attrs = task.attributes
    return (
        attrs.get("build_platform"),
        attrs.get("build_type"),
        attrs.get("shipping_product", task.task.get("shipping-product")),
    )


def _task_locales(task):
    attrs = task.attributes
    locale = attrs.get("locale")
    if locale:
        return [locale]
    return attrs.get("chunk_locales") or attrs.get("all_locales") or [None]


@from_signed_builds.add
def expand_signed_locales(config, jobs):
    for job in jobs:
        signed = get_primary_dependency(config, job)
        assert signed
        locales = _task_locales(signed)
        if signed.kind == "l10n-signing" and locales == [None]:
            raise ValueError(f"Missing signed locales for {signed.label}")
        for locale in locales:
            locale_job = deepcopy(job)
            if locale:
                locale_job["locale"] = locale
                locale_job["treeherder"] = {"symbol": join_symbol("BMR", locale)}
            yield locale_job


class BeetmoverDescriptionSchema(Schema, kw_only=True):
    # unique label to describe this beetmover task, defaults to {dep.label}-beetmover
    label: str
    dependencies: TaskDescriptionSchema.__annotations__["dependencies"]  # noqa: F821
    # treeherder is allowed here to override any defaults we use for beetmover.  See
    # taskcluster/gecko_taskgraph/transforms/task.py for the schema details, and the
    # below transforms for defaults of various values.
    treeherder: TaskDescriptionSchema.__annotations__["treeherder"] = None
    attributes: TaskDescriptionSchema.__annotations__["attributes"] = None
    # locale is passed only for l10n beetmoving
    locale: Optional[str] = None
    shipping_phase: TaskDescriptionSchema.__annotations__["shipping_phase"]  # noqa: F821
    task_from: TaskDescriptionSchema.__annotations__["task_from"] = None
    run_on_repo_type: TaskDescriptionSchema.__annotations__["run_on_repo_type"] = None


transforms = TransformSequence()


@transforms.add
def remove_name(config, jobs):
    for job in jobs:
        if "name" in job:
            del job["name"]
        yield job


transforms.add_validate(BeetmoverDescriptionSchema)


@transforms.add
def make_task_description(config, jobs):
    symbols = {}
    for dep in config.kind_dependencies_tasks.values():
        if dep.kind != "upload-symbols" or skip_only_or_not(config.config, dep):
            continue
        for locale in _task_locales(dep):
            key = (_package_identity(dep), locale)
            if key in symbols:
                raise ValueError(f"Multiple symbol uploads for {key}")
            symbols[key] = dep

    for job in jobs:
        signed = get_primary_dependency(config, job)
        assert signed
        source_kinds = [
            kind
            for kind in ("build", "shippable-l10n", "l10n")
            if kind in signed.dependencies
        ]
        if len(source_kinds) != 1:
            raise ValueError(f"Missing unique package source for {signed.label}")
        source = config.kind_dependencies_tasks[signed.dependencies[source_kinds[0]]]
        if _package_identity(source) != _package_identity(signed):
            raise ValueError(f"Mismatched package source for {signed.label}")

        locale = job.get("locale")
        treeherder = inherit_treeherder_from_dep(job, signed)
        symbol = source.task["extra"]["treeherder"]["symbol"]
        treeherder.setdefault("symbol", replace_group(symbol, "BMR"))
        dependencies = {"build": source, "signing": signed}
        upload = symbols.get((_package_identity(signed), locale))
        if upload:
            dependencies["upload-symbols"] = upload

        attributes = copy_attributes_from_dependent_job(signed)
        attributes.update(job.get("attributes", {}))
        if locale:
            attributes["locale"] = locale

        yield {
            "label": job["label"],
            "description": (
                "Beetmover submission for locale '{locale}' for build '"
                "{platform}/{build_type}'".format(
                    locale=locale or "en-US",
                    platform=attributes.get("build_platform"),
                    build_type=attributes.get("build_type"),
                )
            ),
            "worker-type": "beetmover",
            "scopes": [
                get_beetmover_bucket_scope(config),
                get_beetmover_action_scope(config),
            ],
            "dependencies": dependencies,
            "attributes": attributes,
            "run-on-projects": signed.attributes.get("run_on_projects"),
            "run-on-repo-type": job.get("run-on-repo-type", ["git", "hg"]),
            "treeherder": treeherder,
            "shipping-phase": job["shipping-phase"],
            "shipping-product": job.get("shipping-product"),
        }


@transforms.add
def make_task_worker(config, jobs):
    for job in jobs:
        locale = job["attributes"].get("locale")
        platform = job["attributes"]["build_platform"]

        worker = {
            "implementation": "beetmover",
            "release-properties": craft_release_properties(config, job),
            "upstream-artifacts": generate_beetmover_upstream_artifacts(
                config, job, platform, locale
            ),
            "artifact-map": generate_beetmover_artifact_map(
                config, job, platform=platform, locale=locale
            ),
        }

        if locale:
            worker["locale"] = locale
        job["worker"] = worker

        yield job


@transforms.add
def convert_deps(config, jobs):
    for job in jobs:
        job["dependencies"] = {
            name: dep_job.label for name, dep_job in job["dependencies"].items()
        }
        yield job
