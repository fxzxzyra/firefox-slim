# Any copyright is dedicated to the public domain.
# http://creativecommons.org/publicdomain/zero/1.0/

import json
import re
from pathlib import Path

import pytest
from gecko_taskgraph import GECKO
from manifestparser import TestManifest
from mozunit import main

pytestmark = pytest.mark.slow
PARAMS = {
    "head_repository": "https://hg.mozilla.org/mozilla-central",
    "project": "central",
}


def test_generate_graph(optimized_task_graph):
    """Simply tests that generating the graph does not fail."""
    assert len(optimized_task_graph.tasks) > 0


@pytest.mark.parametrize(
    "func,min_expected",
    (
        pytest.param(
            lambda t: t.kind == "build" and "fuzzing" in t.attributes["build_platform"],
            5,
            id="fuzzing builds",
        ),
    ),
)
def test_tasks_are_scheduled(optimized_task_graph, filter_tasks, func, min_expected):
    """Ensure the specified tasks are scheduled on mozilla-central."""
    tasks = [t.label for t in filter_tasks(optimized_task_graph, func)]
    print(tasks)
    assert len(tasks) >= min_expected


def test_test_setting(full_task_graph, filter_tasks):
    """Verify that all test tasks' ``test-setting`` object conforms to the schema."""
    from gecko_taskgraph.transforms.test.other import TestSettingDescriptionSchema
    from taskgraph.util.schema import validate_schema

    tasks = filter_tasks(full_task_graph, lambda t: t.kind == "test")

    failures = []
    for task in tasks:
        try:
            validate_schema(
                TestSettingDescriptionSchema,
                dict(task.task["extra"]["test-setting"]),
                task.label,
            )
        except Exception as e:
            failures.append(e)

    if failures:
        more = None
        # Only display a few failures at once.
        if len(failures) > 10:
            more = len(failures) - 10
            failures = failures[:10]

        failstr = "\n\n" + "\n\n".join(str(e) for e in failures)
        if more:
            failstr += "\n\n" + f"... and {more} more"

        pytest.fail(f"Task validation errors:{failstr}")


@pytest.mark.parametrize("suite,option", [("talos", "suite"), ("raptor", "test")])
def test_performance_task_targets(full_task_graph, suite, option):
    root = Path(GECKO)
    if suite == "talos":
        catalog = json.loads((root / "testing/talos/talos.json").read_text())["suites"]
    else:
        manifest = TestManifest(
            [str(root / "testing/raptor/raptor/raptor.toml")], strict=False
        )
        catalog = {test["name"] for test in manifest.tests}

    tasks = [
        task
        for task in full_task_graph.tasks.values()
        if task.task.get("extra", {}).get("suite") == suite
    ]
    assert tasks
    for task in tasks:
        command = json.dumps(task.task["payload"]["command"])
        targets = re.findall(r"--" + option + r"(?:=|\s+)([\w-]+)", command)
        assert targets, task.label
        assert set(targets) <= set(catalog), (task.label, targets)


if __name__ == "__main__":
    main()
