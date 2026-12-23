# Any copyright is dedicated to the Public Domain.
# https://creativecommons.org/publicdomain/zero/1.0/

import re
from textwrap import dedent
from unittest.mock import MagicMock

import mozunit
import pytest
from tryselect.selectors import scriptworker


def test_release(run_mach, capfd):
    cmd = [
        "try",
        "scriptworker",
        "--no-push",
        "tree",
    ]
    assert run_mach(cmd) == 0

    output = capfd.readouterr().out
    print(output)

    expected = re.compile(
        dedent(
            r"""
        Pushed via `mach try scriptworker`
        Calculated try_task_config.json:
        {
            "parameters": {
                "app_version": "\d+\.\d+",
                "build_number": \d+,
    """
        ).lstrip(),
        re.MULTILINE,
    )
    assert expected.search(output)


@pytest.mark.parametrize(
    "task_type", ["linux-signing", "beetmover-candidates", "bouncer-submit", "tree"]
)
def test_selected_tasks_reuse_release_parameters(monkeypatch, task_type):
    previous = {
        "app_version": "159.0",
        "build_number": 2,
        "next_version": "160.0",
        "release_product": "firefox",
        "release_type": "release",
        "version": "159.0",
    }
    selected = scriptworker.TASK_TYPES[task_type]
    existing = {label: "existing-id" for label in selected}
    existing["build-to-reuse"] = "retained-id"
    monkeypatch.setattr(
        scriptworker,
        "get_releases",
        lambda branch: [
            {"phases": [{"name": "ship_firefox", "actionTaskId": "previous-graph"}]}
        ],
    )
    monkeypatch.setattr(
        scriptworker, "get_hg_file", lambda params, path: "locale-source-data"
    )
    monkeypatch.setattr(
        "gecko_taskgraph.util.taskgraph.find_existing_tasks", lambda ids: dict(existing)
    )
    monkeypatch.setattr(
        "taskgraph.util.taskcluster.get_artifact", lambda task, artifact: previous
    )
    push = MagicMock(return_value="selected")
    monkeypatch.setattr(scriptworker, "push_to_try", push)

    assert (
        scriptworker.run(MagicMock(), task_type, "release", dry_run=True) == "selected"
    )
    config = push.call_args.kwargs["try_task_config"]
    assert config["parameters"] == {
        **previous,
        "optimize_target_tasks": True,
        "existing_tasks": {"build-to-reuse": "retained-id"},
        "try_task_config": {"tasks": selected},
    }
    assert push.call_args.kwargs["dry_run"] is True


if __name__ == "__main__":
    mozunit.main()
