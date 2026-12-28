# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL was not distributed with this
# file, You can obtain one at http://mozilla.org/MPL/2.0/.

import copy
from pathlib import Path
from types import SimpleNamespace

import pytest
from mozunit import main
from taskgraph.loader.transform import loader
from taskgraph.task import Task
from taskgraph.transforms.from_deps import from_deps
from taskgraph.transforms.task_context import transforms as task_context
from taskgraph.util.yaml import load_yaml

from gecko_taskgraph import task_context as context_registration  # noqa: F401
from gecko_taskgraph.transforms import job as job_registration  # noqa: F401
from gecko_taskgraph.transforms.beetmover_repackage import (
    expand_signed_locales,
    from_signed_builds,
    make_task_description,
)
from gecko_taskgraph.transforms.beetmover_repackage import (
    transforms as upload_transforms,
)
from gecko_taskgraph.transforms.name_sanity import make_label
from gecko_taskgraph.transforms.release_beetmover_signed_addons import (
    transforms as langpack_transforms,
)


def package_tasks(arch, variant, mode, optional):
    product = "devedition" if variant == "devedition" else "firefox"
    platform = arch + "-" + variant
    attrs = {
        "build_platform": platform,
        "build_type": "opt",
        "shipping_product": product,
        "run_on_projects": ["release"],
        "shipping_phase": "promote",
        "shippable": True,
    }
    tasks = []
    locales = ["de"] if mode == "single" else ["de", "fr"]

    def add(kind, suffix="", extra=None, deps=None):
        task = Task(
            kind=kind,
            label=kind + "-" + platform + suffix,
            attributes={**attrs, **(extra or {})},
            task={
                "shipping-product": product,
                "extra": {
                    "treeherder": {
                        "symbol": "B",
                        "machine": {"platform": platform},
                        "collection": {"opt": True},
                        "tier": 1,
                    }
                },
            },
            dependencies=deps or {},
        )
        tasks.append(task)
        return task

    build = add("build")
    add("build-signing", deps={"build": build.label})
    locale_attrs = (
        {"locale": "de"}
        if mode == "single"
        else {"chunk_locales": locales, "l10n_chunk": "1"}
        if mode == "chunk"
        else {"all_locales": locales}
    )
    source = add("shippable-l10n", "-locales", locale_attrs)
    add("l10n-signing", "-locales", locale_attrs, {"shippable-l10n": source.label})
    if optional == "symbols":
        add("upload-symbols")
        add("upload-symbols", "-other-product", {"shipping_product": "another-product"})
    return tasks, locales


def package_config(graph_config, tasks, kind="beetmover-repackage"):
    path = Path(__file__).resolve().parents[2] / "kinds" / kind
    config = load_yaml(str(path), "kind.yml")
    template = list(loader(kind, str(path), config, {}, [], False))[0]
    context = SimpleNamespace(
        kind=kind,
        config=config,
        graph_config=graph_config,
        kind_dependencies_tasks={task.label: task for task in tasks},
        params={
            "project": "mozilla-central",
            "release_type": "beta"
            if tasks[0].attributes["shipping_product"] == "devedition"
            else "nightly",
            "level": "3",
            "version": "159.0",
            "app_version": "159.0",
            "next_version": "160.0",
            "build_number": 1,
            "build_date": 1797900000,
            "moz_build_date": "20261223000000",
            "head_rev": "source-unit-fixture",
        },
    )
    jobs = list(from_deps(context, [copy.deepcopy(template)]))
    return context, jobs


def describe_packages(config, jobs):
    jobs = expand_signed_locales(config, jobs)
    jobs = make_label(config, jobs)
    return list(make_task_description(config, jobs))


@pytest.mark.parametrize("arch", ["linux64", "linux64-aarch64"])
@pytest.mark.parametrize("variant", ["shippable", "devedition"])
@pytest.mark.parametrize("mode", ["single", "chunk", "unchunked"])
@pytest.mark.parametrize("optional", ["none", "symbols"])
def test_signed_package_locale_sources(graph_config, arch, variant, mode, optional):
    tasks, locales = package_tasks(arch, variant, mode, optional)
    config, jobs = package_config(graph_config, tasks)
    result = describe_packages(config, jobs)
    assert len(result) == len(locales) + 1
    assert len({job["label"] for job in result}) == len(result)
    assert {job["attributes"].get("locale") for job in result} == {None, *locales}
    for job in result:
        locale = job["attributes"].get("locale")
        deps = job["dependencies"]
        assert deps["build"].kind == ("shippable-l10n" if locale else "build")
        assert deps["signing"].kind == ("l10n-signing" if locale else "build-signing")
        assert all(dep.label in config.kind_dependencies_tasks for dep in deps.values())
        assert all(
            dep.attributes["shipping_product"] == job["attributes"]["shipping_product"]
            for dep in deps.values()
        )
        assert ("upload-symbols" in deps) == (not locale and optional == "symbols")

    expanded = from_signed_builds(config, copy.deepcopy(jobs))
    named = make_label(config, expanded)
    workers = list(upload_transforms(config, named))
    assert len(workers) == len(locales) + 1
    for worker in workers:
        assert all(
            label in config.kind_dependencies_tasks
            for label in worker["dependencies"].values()
        )
        paths = [
            path
            for group in worker["worker"]["upstream-artifacts"]
            for path in group["paths"]
        ]
        assert any(path.endswith("/target.tar.xz") for path in paths)
        assert any(path.endswith("/target.langpack.xpi") for path in paths) is (
            arch == "linux64"
        )


@pytest.mark.parametrize("variant", ["shippable", "devedition"])
def test_signed_langpacks_for_aarch64(graph_config, variant):
    tasks, locales = package_tasks("linux64", variant, "chunk", "none")
    config, jobs = package_config(
        graph_config, tasks, "release-beetmover-signed-langpacks"
    )
    named = make_label(config, jobs)
    uploads = list(langpack_transforms(config, task_context(config, named)))
    assert len(uploads) == 2
    for job in uploads:
        source = config.kind_dependencies_tasks[job["dependencies"]["langpack-copy"]]
        assert source.attributes["build_platform"] == f"linux64-{variant}"
        expected = locales if source.kind == "l10n-signing" else ["en-US"]
        artifacts = job["worker"]["artifact-map"]
        assert sorted(entry["locale"] for entry in artifacts) == sorted(expected)
        for entry in artifacts:
            ((path, info),) = entry["paths"].items()
            assert path.endswith("/target.langpack.xpi")
            # Nightly shares the en-US path across architectures.
            shared = variant == "shippable" and entry["locale"] == "en-US"
            assert info["destinations"]
            for dest in info["destinations"]:
                assert ("linux-aarch64" in dest) == (not shared)
            if variant == "devedition":
                expected_path = f"linux-aarch64/xpi/{entry['locale']}.xpi"
                assert info["checksums_path"] == expected_path
                assert info["expiry"] == {"relative-datestamp": "1 year"}


def test_missing_signed_locales_fails(graph_config):
    tasks, _ = package_tasks("linux64", "shippable", "chunk", "none")
    signed = next(task for task in tasks if task.kind == "l10n-signing")
    signed.attributes.pop("chunk_locales")
    config, jobs = package_config(graph_config, tasks)
    with pytest.raises(ValueError):
        describe_packages(config, jobs)


def test_missing_package_source_fails(graph_config):
    tasks, _ = package_tasks("linux64", "shippable", "chunk", "none")
    next(task for task in tasks if task.kind == "build-signing").dependencies.clear()
    config, jobs = package_config(graph_config, tasks)
    with pytest.raises(ValueError):
        describe_packages(config, jobs)


def test_duplicate_optional_source_fails(graph_config):
    tasks, _ = package_tasks("linux64", "shippable", "chunk", "symbols")
    duplicate = copy.deepcopy(
        next(task for task in tasks if task.kind == "upload-symbols")
    )
    duplicate.label += "-duplicate"
    tasks.append(duplicate)
    config, jobs = package_config(graph_config, tasks)
    with pytest.raises(ValueError):
        describe_packages(config, jobs)


if __name__ == "__main__":
    main()
