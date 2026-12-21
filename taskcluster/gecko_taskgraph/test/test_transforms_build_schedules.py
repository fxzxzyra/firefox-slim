import pytest
from mozunit import main

from gecko_taskgraph.transforms.build_schedules import set_build_schedules_optimization


@pytest.mark.parametrize(
    "task,expected",
    (
        pytest.param({"when": "foo"}, None, id="conditional"),
        pytest.param(
            {"optimization": {"always": []}},
            {"always": []},
            id="existing-optimization",
        ),
        pytest.param(
            {"attributes": {"build_platform": "linux64/opt"}},
            {"build": ["linux", "firefox"]},
            id="linux",
        ),
        pytest.param(
            {"attributes": {"build_platform": "linux64-aarch64/opt"}},
            {"build": ["linux", "firefox"]},
            id="linux-aarch64",
        ),
    ),
)
def test_build_schedules(run_transform, task, expected):
    tasks = list(run_transform(set_build_schedules_optimization, [task], kind="build"))
    assert len(tasks) == 1
    assert tasks[0].get("optimization") == expected


if __name__ == "__main__":
    main()
