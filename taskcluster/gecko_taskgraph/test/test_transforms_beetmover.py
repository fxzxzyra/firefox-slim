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
from taskgraph.util.yaml import load_yaml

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


def package_tasks(arch, variant, mode, optional):
    product = "devedition" if variant == "devedition" else "firefox"
    platform = arch + "-" + variant
    attrs = {
        "build_platform": platform,
        "build_type": "opt",
        "shipping_product": product,
        "run_on_projects": ["release"],
        "shipping_phase": "promote",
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
    if optional in ("deb", "all"):
        add("repackage-deb")
        add("repackage-deb", "-other-product", {"shipping_product": "another-product"})
        for locale in locales:
            add(
                "repackage-deb-l10n",
                "-" + locale,
                {
                    "locale": locale,
                    "chunk_locales": locales,
                },
            )
    if optional in ("symbols", "all"):
        add("upload-symbols")
    if optional == "dummy-symbols":
        add("upload-symbols-dummy")
    return tasks, locales


def package_config(graph_config, tasks):
    path = Path(__file__).resolve().parents[2] / "kinds/beetmover-repackage"
    config = load_yaml(str(path), "kind.yml")
    template = list(loader("beetmover-repackage", str(path), config, {}, [], False))[0]
    context = SimpleNamespace(
        kind="beetmover-repackage",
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
@pytest.mark.parametrize("optional", ["none", "deb", "symbols", "all", "dummy-symbols"])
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
        deb = "repackage-deb-l10n" if locale else "repackage-deb"
        assert (deb in deps) == (optional in ("deb", "all"))
        if locale and deb in deps:
            assert deps[deb].attributes["locale"] == locale
        assert ("upload-symbols" in deps) == (
            not locale and optional in ("symbols", "all")
        )
        assert ("upload-symbols-dummy" in deps) == (
            not locale and optional == "dummy-symbols"
        )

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
    tasks, _ = package_tasks("linux64", "shippable", "chunk", "deb")
    duplicate = copy.deepcopy(
        next(task for task in tasks if task.kind == "repackage-deb")
    )
    duplicate.label += "-duplicate"
    tasks.append(duplicate)
    config, jobs = package_config(graph_config, tasks)
    with pytest.raises(ValueError):
        describe_packages(config, jobs)


if __name__ == "__main__":
    main()
