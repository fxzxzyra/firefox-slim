# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL was not distributed with this
# file, You can obtain one at http://mozilla.org/MPL/2.0/.

import contextlib
import os
import pathlib
from unittest import mock

import mozunit
import pytest
from tryselect.selectors.perf import (
    MAX_PERF_TASKS,
    InvalidCategoryException,
    InvalidRegressionDetectorQuery,
    PerfParser,
    run,
)
from tryselect.selectors.perf_preview import plain_display
from tryselect.selectors.perfselector.perfpushinfo import PerfPushInfo

here = os.path.abspath(os.path.dirname(__file__))
FTG_SAMPLE_PATH = pathlib.Path(here, "full-task-graph-perf-test.json")

TASKS = [
    "test-linux1804-64-shippable-qr/opt-browsertime-benchmark-firefox-motionmark-animometer-1-3",
    "test-linux1804-64-shippable-qr/opt-browsertime-benchmark-wasm-firefox-wasm-godot-optimizing",
    "test-linux1804-64-shippable-qr/opt-browsertime-benchmark-firefox-webaudio",
    "test-linux1804-64-shippable-qr/opt-browsertime-benchmark-firefox-speedometer2",
    "test-linux1804-64-shippable-qr/opt-browsertime-benchmark-wasm-firefox-wasm-misc",
    "test-linux1804-64-shippable-qr/opt-browsertime-benchmark-firefox-jetstream2",
    "test-linux1804-64-shippable-qr/opt-browsertime-benchmark-firefox-ares6",
    "test-linux1804-64-shippable-qr/opt-browsertime-benchmark-wasm-firefox-wasm-misc-optimizing",
    "test-linux1804-64-shippable-qr/opt-browsertime-benchmark-firefox-sunspider",
    "test-linux1804-64-shippable-qr/opt-browsertime-benchmark-firefox-matrix-react-bench",
    "test-linux1804-64-shippable-qr/opt-browsertime-benchmark-wasm-firefox-wasm-godot-baseline",
    "test-linux1804-64-shippable-qr/opt-browsertime-benchmark-firefox-twitch-animation",
    "test-linux1804-64-shippable-qr/opt-browsertime-benchmark-firefox-assorted-dom",
    "test-linux1804-64-shippable-qr/opt-browsertime-benchmark-firefox-stylebench",
    "test-linux1804-64-shippable-qr/opt-browsertime-benchmark-wasm-firefox-wasm-misc-baseline",
    "test-linux1804-64-shippable-qr/opt-browsertime-benchmark-firefox-motionmark-htmlsuite-1-3",
    "test-linux1804-64-shippable-qr/opt-browsertime-benchmark-firefox-unity-webgl",
    "test-linux1804-64-shippable-qr/opt-browsertime-benchmark-wasm-firefox-wasm-godot",
    "test-linux1804-64-shippable-qr/opt-browsertime-amazon",
]


@contextlib.contextmanager
def category_reset():
    try:
        original_categories = PerfParser.categories
        yield
    finally:
        PerfParser.categories = original_categories


@pytest.fixture(autouse=True)
def reset_push_info(monkeypatch):
    monkeypatch.setattr(PerfParser, "push_info", PerfPushInfo())


def test_default_categories():
    categories = PerfParser.get_categories()
    assert categories["Benchmarks linux"]["queries"] == {
        "raptor": [
            "'browsertime 'benchmark !tp6-bench",
            "!clang 'linux 'shippable",
            "!bytecode",
            "!live",
            "!profil",
            "!-nv",
            "!chrom",
            "!m-car",
        ]
    }
    assert set(categories["Resource Usage linux"]["queries"]) == {"awsy", "talos"}
    assert "Pageload linux chrome" not in categories
    assert "Pageload linux custom-car" not in categories
    assert "Pageload linux firefox live-sites" not in categories


@pytest.mark.parametrize(
    "app, flag, query",
    [("chrome", "chrome", "'chrome"), ("custom-car", "custom_car", "'m-car")],
)
def test_requested_browser(app, flag, query):
    categories = PerfParser.get_categories(requested_apps=[app], **{flag: True})
    assert "Talos PerfTests linux" not in categories
    assert "Pageload linux firefox" not in categories
    for label in ["Pageload linux", f"Pageload linux {app}"]:
        assert query in categories[label]["queries"]["raptor"]


def test_mixed_suite_browser_restrictions():
    categories = PerfParser.get_categories(chrome=True)
    name = "Graphics, & Media Playback linux"
    assert set(categories[name]["queries"]) == {"talos", "raptor"}
    assert set(categories[f"{name} chrome"]["queries"]) == {"raptor"}


def test_variant_combinations():
    categories = PerfParser.get_categories(live_sites=True, profile=True, chrome=True)
    assert "Pageload linux chrome live-sites" in categories
    assert "Pageload linux chrome profiling" not in categories
    assert "Benchmarks linux profiling" not in categories
    assert "!profil" in categories["Benchmarks linux"]["queries"]["raptor"]
    assert "Talos PerfTests linux live-sites" not in categories
    base = categories["Pageload linux"]["queries"]["raptor"]
    assert "!profil" not in base and "!live" not in base
    combined = categories["Pageload linux firefox live-sites+profiling"]
    assert "'live" in combined["queries"]["raptor"]
    assert "'profil" in combined["queries"]["raptor"]


def test_variant_selection():
    requested = ["bytecode-cached"]
    categories = PerfParser.get_categories(requested_variants=requested, profile=True)
    assert requested == ["bytecode-cached"]
    assert "Pageload linux firefox bytecode-cached+profiling" in categories
    assert "Pageload linux firefox live-sites" not in categories
    assert "DAMP (Devtools) linux firefox profiling" in categories
    assert "DAMP (Devtools) linux firefox bytecode-cached" not in categories


@pytest.mark.parametrize("non_pgo", [True, False])
def test_category_expansion_with_non_pgo_flag(non_pgo):
    categories = PerfParser.get_categories(non_pgo=non_pgo)
    for category in categories.values():
        for suite, queries in category["queries"].items():
            assert "'linux" in queries[1]
            if suite != "perftest":
                assert ("!shippable !nightlyasrelease" in queries[1]) == non_pgo
                assert ("'shippable" in queries[1]) != non_pgo


@pytest.mark.parametrize(
    "options, call_counts, log_ind, expected_log_message",
    [
        (
            {},
            [9, 2, 2, 10, 2, 1],
            2,
            (
                "\n!!!NOTE!!!\n You'll be able to find a performance comparison "
                "here once the tests are complete (the autodetected framework "
                "selection may not show all of your tests):\n"
                " https://perf.compare/compare-results?"
                "baseRev=revision&newRev=revision&baseRepo=try&newRepo=try&framework=13\n"
            ),
        ),
        (
            {"query": "'Pageload 'linux 'firefox"},
            [9, 2, 2, 10, 2, 1],
            2,
            (
                "\n!!!NOTE!!!\n You'll be able to find a performance comparison "
                "here once the tests are complete (the autodetected framework "
                "selection may not show all of your tests):\n"
                " https://perf.compare/compare-results?"
                "baseRev=revision&newRev=revision&baseRepo=try&newRepo=try&framework=13\n"
            ),
        ),
        (
            {"cached_revision": "cached_base_revision"},
            [9, 1, 1, 10, 2, 0],
            2,
            (
                "\n!!!NOTE!!!\n You'll be able to find a performance comparison "
                "here once the tests are complete (the autodetected framework "
                "selection may not show all of your tests):\n"
                " https://perf.compare/compare-results?"
                "baseRev=cached_base_revision&newRev=revision&"
                "baseRepo=try&newRepo=try&framework=13\n"
            ),
        ),
        (
            {"dry_run": True},
            [9, 1, 1, 4, 2, 0],
            2,
            (
                "If you need any help, you can find us in the #perf-help Matrix channel:\n"
                "https://matrix.to/#/#perf-help:mozilla.org\n"
            ),
        ),
        (
            {"show_all": True},
            [1, 2, 2, 8, 2, 1],
            0,
            (
                "\n!!!NOTE!!!\n You'll be able to find a performance comparison "
                "here once the tests are complete (the autodetected framework "
                "selection may not show all of your tests):\n"
                " https://perf.compare/compare-results?"
                "baseRev=revision&newRev=revision&baseRepo=try&newRepo=try&framework=1\n"
            ),
        ),
        (
            {"show_all": True, "query": "'shippable !32 speedometer 'firefox"},
            [1, 2, 2, 8, 2, 1],
            0,
            (
                "\n!!!NOTE!!!\n You'll be able to find a performance comparison "
                "here once the tests are complete (the autodetected framework "
                "selection may not show all of your tests):\n"
                " https://perf.compare/compare-results?"
                "baseRev=revision&newRev=revision&baseRepo=try&newRepo=try&framework=1\n"
            ),
        ),
        (
            {"single_run": True},
            [9, 1, 1, 4, 2, 0],
            2,
            (
                "If you need any help, you can find us in the #perf-help Matrix channel:\n"
                "https://matrix.to/#/#perf-help:mozilla.org\n"
            ),
        ),
        (
            {"detect_changes": True},
            [10, 2, 2, 10, 2, 1],
            2,
            (
                "\n!!!NOTE!!!\n You'll be able to find a performance comparison "
                "here once the tests are complete (the autodetected framework "
                "selection may not show all of your tests):\n"
                " https://perf.compare/compare-results?"
                "baseRev=revision&newRev=revision&baseRepo=try&newRepo=try&framework=13\n"
            ),
        ),
        (
            {"tests": ["amazon"]},
            [8, 2, 2, 10, 2, 1],
            2,
            (
                "\n!!!NOTE!!!\n You'll be able to find a performance comparison "
                "here once the tests are complete (the autodetected framework "
                "selection may not show all of your tests):\n"
                " https://perf.compare/compare-results?"
                "baseRev=revision&newRev=revision&baseRepo=try&newRepo=try&framework=13\n"
            ),
        ),
        (
            {"tests": ["amazon"], "alert": "000"},
            [0, 2, 2, 9, 2, 1],
            1,
            (
                "\n!!!NOTE!!!\n You'll be able to find a performance comparison "
                "here once the tests are complete (the autodetected framework "
                "selection may not show all of your tests):\n"
                " https://perf.compare/compare-results?"
                "baseRev=revision&newRev=revision&baseRepo=try&newRepo=try&framework=1\n"
            ),
        ),
        (
            {"tests": ["amazon"], "show_all": True},
            [1, 2, 2, 8, 2, 1],
            0,
            (
                "\n!!!NOTE!!!\n You'll be able to find a performance comparison "
                "here once the tests are complete (the autodetected framework "
                "selection may not show all of your tests):\n"
                " https://perf.compare/compare-results?"
                "baseRev=revision&newRev=revision&baseRepo=try&newRepo=try&framework=1\n"
            ),
        ),
    ],
)
def test_full_run(options, call_counts, log_ind, expected_log_message):
    with mock.patch("tryselect.selectors.perf.push_to_try") as ptt, mock.patch(
        "tryselect.selectors.perf.run_fzf"
    ) as fzf, mock.patch(
        "tryselect.selectors.perf.get_repository_object", new=mock.MagicMock()
    ), mock.patch(
        "tryselect.selectors.perf.LogProcessor.revision",
        new_callable=mock.PropertyMock,
        return_value="revision",
    ) as logger, mock.patch(
        "tryselect.selectors.perf.PerfParser.check_cached_revision",
    ) as ccr, mock.patch(
        "tryselect.selectors.perf.PerfParser.save_revision_treeherder"
    ) as srt, mock.patch(
        "tryselect.selectors.perf.print",
    ) as perf_print, mock.patch(
        "tryselect.selectors.perf.PerfParser.set_categories_for_test"
    ) as tests_mock, mock.patch("tryselect.selectors.perf.requests") as requests_mock:

        def test_mock_func(*args, **kwargs):
            """Used for testing any --test functionality."""
            PerfParser.categories = {
                "test 1": {
                    "query": {"raptor": ["test 1"]},
                    "tasks": [],
                    "description": "",
                },
                "test 2": {
                    "query": {"raptor": ["test 2"]},
                    "tasks": [],
                    "description": "",
                },
                "amazon": {
                    "query": {"raptor": ["amazon"]},
                    "tasks": [],
                    "description": "",
                },
            }
            fzf.side_effect = [
                ["", ["test 1 linux firefox"]],
                ["", TASKS],
                ["", TASKS],
                ["", TASKS],
                ["", TASKS],
                ["", TASKS],
                ["", TASKS],
                ["", TASKS],
                ["", TASKS],
                ["", TASKS],
                ["", TASKS],
                ["", TASKS],
            ]
            return ["task 1", "task 2", "amazon"]

        tests_mock.side_effect = test_mock_func

        get_mock = mock.MagicMock()
        get_mock.status_code.return_value = 200
        get_mock.json.return_value = {"tasks": ["task 1", "task 2"]}
        requests_mock.get.return_value = get_mock

        fzf_side_effects = [
            ["", ["Benchmarks linux"]],
            ["", TASKS],
            ["", TASKS],
            ["", TASKS],
            ["", TASKS],
            ["", TASKS],
            ["", TASKS],
            ["", TASKS],
            ["", TASKS],
            ["", ["Perftest Change Detector"]],
        ]
        # Number of side effects for fzf should always be greater than
        # or equal to the number of calls expected
        assert len(fzf_side_effects) >= call_counts[0]

        fzf.side_effect = fzf_side_effects
        ccr.return_value = options.get("cached_revision", None)

        options["push_to_vcs"] = True
        with category_reset():
            run(**options)

        assert fzf.call_count == call_counts[0]
        assert ptt.call_count == call_counts[1]
        assert logger.call_count == call_counts[2]
        assert perf_print.call_count == call_counts[3]
        assert ccr.call_count == call_counts[4]
        assert srt.call_count == call_counts[5]
        assert perf_print.call_args_list[log_ind][0][0] == expected_log_message


@pytest.mark.parametrize(
    "options, call_counts, log_ind, expected_log_message",
    [
        (
            {"tests": ["amazon"], "show_all": True},
            [1, 2, 0, 8, 2, 1],
            0,
            (
                "\n!!!NOTE!!!\n You'll be able to find a performance comparison "
                "here once the tests are complete (the autodetected framework "
                "selection may not show all of your tests):\n"
                " https://perf.compare/compare-lando-results?"
                "landoInstance=lando-test&baseLando=42&newLando=43&"
                "baseRepo=try&newRepo=try&framework=1\n"
            ),
        ),
    ],
)
def test_full_run_lando(
    mock_push_to_lando_try, options, call_counts, log_ind, expected_log_message
):
    with mock_push_to_lando_try as ptt_lando, mock.patch(
        "tryselect.selectors.perf.push_to_try"
    ) as ptt, mock.patch("tryselect.selectors.perf.run_fzf") as fzf, mock.patch(
        "tryselect.selectors.perf.get_repository_object", new=mock.MagicMock()
    ), mock.patch(
        "tryselect.selectors.perf.LogProcessor.revision",
        new_callable=mock.PropertyMock,
        return_value="revision",
    ) as logger, mock.patch(
        "tryselect.selectors.perf.PerfParser.check_cached_revision",
    ) as ccr, mock.patch(
        "tryselect.selectors.perf.PerfParser.save_revision_treeherder"
    ) as srt, mock.patch(
        "tryselect.selectors.perf.print",
    ) as perf_print, mock.patch(
        "tryselect.selectors.perf.PerfParser.set_categories_for_test"
    ) as tests_mock, mock.patch("tryselect.selectors.perf.requests") as requests_mock:

        def test_mock_func(*args, **kwargs):
            """Used for testing any --test functionality."""
            PerfParser.categories = {
                "test 1": {
                    "query": {"raptor": ["test 1"]},
                    "tasks": [],
                    "description": "",
                },
                "test 2": {
                    "query": {"raptor": ["test 2"]},
                    "tasks": [],
                    "description": "",
                },
                "amazon": {
                    "query": {"raptor": ["amazon"]},
                    "tasks": [],
                    "description": "",
                },
            }

            fzf.side_effect = [
                ["", ["test 1 linux firefox"]],
                ["", TASKS],
                ["", TASKS],
                ["", TASKS],
                ["", TASKS],
                ["", TASKS],
                ["", TASKS],
                ["", TASKS],
                ["", TASKS],
                ["", TASKS],
                ["", TASKS],
                ["", TASKS],
            ]
            return ["task 1", "task 2", "amazon"]

        tests_mock.side_effect = test_mock_func

        get_mock = mock.MagicMock()
        get_mock.status_code.return_value = 200
        get_mock.json.return_value = {"tasks": ["task 1", "task 2"]}
        requests_mock.get.return_value = get_mock

        # Get the Lando return data from the fixture, and use it to build the return
        # values for the subsequent calls to PTT
        ptt_lando_job = ptt_lando.return_value
        ptt_lando_job2 = ptt_lando_job.copy()
        ptt_lando_job2["lando_job_id"] += 1
        ptt.side_effect = [ptt_lando_job, ptt_lando_job2]

        fzf_side_effects = [
            ["", ["Benchmarks linux"]],
            ["", TASKS],
            ["", TASKS],
            ["", TASKS],
            ["", TASKS],
            ["", TASKS],
            ["", TASKS],
            ["", TASKS],
            ["", TASKS],
            ["", ["Perftest Change Detector"]],
        ]
        # Number of side effects for fzf should always be greater than
        # or equal to the number of calls expected
        assert len(fzf_side_effects) >= call_counts[0]

        fzf.side_effect = fzf_side_effects
        ccr.return_value = options.get("cached_revision", None)

        options["push_to_vcs"] = False
        with category_reset():
            run(**options)

        assert fzf.call_count == call_counts[0]
        assert ptt.call_count == call_counts[1]
        assert logger.call_count == call_counts[2]
        assert perf_print.call_count == call_counts[3]
        assert ccr.call_count == call_counts[4]
        assert srt.call_count == call_counts[5]
        assert perf_print.call_args_list[log_ind][0][0] == expected_log_message


@pytest.mark.parametrize(
    "options, call_counts, log_ind, expected_log_message, expected_failure",
    [
        (
            {"detect_changes": True},
            [10, 0, 0, 2, 1],
            1,
            (
                "Executing raptor queries: 'browsertime 'benchmark !tp6-bench, !clang 'linux "
                "'shippable, !bytecode, !live, !profil, !-nv, !chrom, !m-car"
            ),
            InvalidRegressionDetectorQuery,
        ),
    ],
)
def test_change_detection_task_injection_failure(
    options,
    call_counts,
    log_ind,
    expected_log_message,
    expected_failure,
):

    with mock.patch("tryselect.selectors.perf.push_to_try") as ptt, mock.patch(
        "tryselect.selectors.perf.run_fzf"
    ) as fzf, mock.patch(
        "tryselect.selectors.perf.get_repository_object", new=mock.MagicMock()
    ), mock.patch(
        "tryselect.selectors.perf.LogProcessor.revision",
        new_callable=mock.PropertyMock,
        return_value="revision",
    ) as logger, mock.patch(
        "tryselect.selectors.perf.PerfParser.check_cached_revision"
    ) as ccr, mock.patch(
        "tryselect.selectors.perf.print",
    ) as perf_print:
        fzf_side_effects = [
            ["", ["Benchmarks linux"]],
            ["", TASKS],
            ["", TASKS],
            ["", TASKS],
            ["", TASKS],
            ["", TASKS],
            ["", TASKS],
            ["", TASKS],
            ["", TASKS],
            ["", TASKS],
            ["", TASKS],
            ["", TASKS],
        ]
        assert len(fzf_side_effects) >= call_counts[0]

        fzf.side_effect = fzf_side_effects

        with pytest.raises(expected_failure):
            run(**options)

        assert fzf.call_count == call_counts[0]
        assert ptt.call_count == call_counts[1]
        assert logger.call_count == call_counts[2]
        assert perf_print.call_count == call_counts[3]
        assert ccr.call_count == call_counts[4]
        assert perf_print.call_args_list[log_ind][0][0] == expected_log_message


@pytest.mark.parametrize(
    "query, should_fail",
    [
        (
            {
                "query": {
                    # Raptor has all variants available so it
                    # should fail on this category
                    "raptor": ["browsertime 'live"],
                }
            },
            True,
        ),
        (
            {
                "query": {
                    # Awsy has no variants defined so it shouldn't fail
                    # on a query like this
                    "awsy": ["browsertime 'live"],
                }
            },
            False,
        ),
    ],
)
def test_category_rules(query, should_fail):
    with category_reset():
        PerfParser.categories = {"test-live": query}
        if should_fail:
            with pytest.raises(InvalidCategoryException):
                PerfParser.run_category_checks()
        else:
            assert PerfParser.run_category_checks()


@pytest.mark.parametrize(
    "args, load_data, return_value, call_counts, exists_cache_file",
    [
        (
            (
                [],
                "base_commit",
            ),
            {
                "base_commit": [
                    {
                        "base_revision_treeherder": "2b04563b5",
                        "date": "2023-03-31",
                        "tasks": [],
                    },
                ],
            },
            "2b04563b5",
            [1, 0],
            True,
        ),
        (
            (
                ["task-a"],
                "subset_base_commit",
            ),
            {
                "subset_base_commit": [
                    {
                        "base_revision_treeherder": "2b04563b5",
                        "date": "2023-03-31",
                        "tasks": ["task-a", "task-b"],
                    },
                ],
            },
            "2b04563b5",
            [1, 0],
            True,
        ),
        (
            ([], "not_exist_cached_base_commit"),
            {
                "base_commit": [
                    {
                        "base_revision_treeherder": "2b04563b5",
                        "date": "2023-03-31",
                        "tasks": [],
                    },
                ],
            },
            None,
            [1, 0],
            True,
        ),
        (
            (
                ["task-a", "task-b"],
                "superset_base_commit",
            ),
            {
                "superset_base_commit": [
                    {
                        "base_revision_treeherder": "2b04563b5",
                        "date": "2023-03-31",
                        "tasks": ["task-a"],
                    },
                ],
            },
            None,
            [1, 0],
            True,
        ),
        (
            ([], None),
            {},
            None,
            [1, 1],
            True,
        ),
        (
            ([], None),
            {},
            None,
            [0, 0],
            False,
        ),
    ],
)
def test_check_cached_revision(
    args, load_data, return_value, call_counts, exists_cache_file
):
    with mock.patch("tryselect.selectors.perf.json.load") as load, mock.patch(
        "tryselect.selectors.perf.json.dump"
    ) as dump, mock.patch(
        "tryselect.selectors.perf.pathlib.Path.is_file"
    ) as is_file, mock.patch("tryselect.selectors.perf.pathlib.Path.open"):
        load.return_value = load_data
        is_file.return_value = exists_cache_file
        result = PerfParser.check_cached_revision(*args)

        assert load.call_count == call_counts[0]
        assert dump.call_count == call_counts[1]
        assert result == return_value


@pytest.mark.parametrize(
    "cached_lando_instance, current_lando_instance, expected_return",
    [
        # Cache from old lando, current push on new lando -> miss
        ("lando-prod", "lando-prod-2025", None),
        # Cache from new lando, current push on old lando -> miss
        ("lando-prod-2025", "lando-prod", None),
        # Both on the same (new) lando -> hit
        ("lando-prod-2025", "lando-prod-2025", "2b04563b5"),
    ],
)
def test_check_cached_revision_lando_instance_change(
    cached_lando_instance, current_lando_instance, expected_return
):
    load_data = {
        "lando_base_commit": [
            {
                "base_revision_treeherder": "2b04563b5",
                "date": "2023-03-31",
                "tasks": [],
                "lando": True,
                "lando_instance": cached_lando_instance,
            },
        ],
    }
    with mock.patch("tryselect.selectors.perf.json.load") as load, mock.patch(
        "tryselect.selectors.perf.json.dump"
    ), mock.patch(
        "tryselect.selectors.perf.pathlib.Path.is_file"
    ) as is_file, mock.patch("tryselect.selectors.perf.pathlib.Path.open"), mock.patch(
        "tryselect.selectors.perf.PerfParser.determine_lando_instance",
        return_value=current_lando_instance,
    ):
        load.return_value = load_data
        is_file.return_value = True

        result = PerfParser.check_cached_revision(
            [], "lando_base_commit", push_to_vcs=False
        )

        assert result == expected_return


@pytest.mark.parametrize(
    "args, call_counts, exists_cache_file",
    [
        (
            ["base_commit", "base_revision_treeherder"],
            [0, 1],
            False,
        ),
        (
            ["base_commit", "base_revision_treeherder"],
            [1, 1],
            True,
        ),
    ],
)
def test_save_revision_treeherder(args, call_counts, exists_cache_file):
    with mock.patch("tryselect.selectors.perf.json.load") as load, mock.patch(
        "tryselect.selectors.perf.json.dump"
    ) as dump, mock.patch(
        "tryselect.selectors.perf.pathlib.Path.is_file"
    ) as is_file, mock.patch("tryselect.selectors.perf.pathlib.Path.open"):
        is_file.return_value = exists_cache_file

        PerfParser.push_info.base_revision = "base_revision_treeherder"
        PerfParser.save_revision_treeherder(TASKS, args[0], True)

        assert load.call_count == call_counts[0]
        assert dump.call_count == call_counts[1]


@pytest.mark.parametrize(
    "total_tasks, options, call_counts, expected_log_message, expected_failure",
    [
        (
            MAX_PERF_TASKS + 1,
            {},
            [1, 0, 0, 1],
            (
                "\n\n----------------------------------------------------------------------------------------------\n"
                f"You have selected {MAX_PERF_TASKS + 1} total test runs! (selected tasks({MAX_PERF_TASKS + 1}) * rebuild"
                f" count(1) \nThese tests won't be triggered as the current maximum for a single ./mach try "
                f"perf run is {MAX_PERF_TASKS}. \nIf this was unexpected, please file a bug in Testing :: Performance."
                "\n----------------------------------------------------------------------------------------------\n\n"
            ),
            True,
        ),
        (
            MAX_PERF_TASKS,
            {"show_all": True},
            [9, 0, 0, 8],
            (
                "For more information on the performance tests, see our "
                "PerfDocs here:\nhttps://firefox-source-docs.mozilla.org/testing/perfdocs/"
            ),
            False,
        ),
        (
            int((MAX_PERF_TASKS + 2) / 2),
            {
                "show_all": True,
                "try_config_params": {"try_task_config": {"rebuild": 2}},
            },
            [1, 0, 0, 1],
            (
                "\n\n----------------------------------------------------------------------------------------------\n"
                f"You have selected {int((MAX_PERF_TASKS + 2) / 2) * 2} total test runs! (selected tasks("
                f"{int((MAX_PERF_TASKS + 2) / 2)}) * rebuild"
                f" count(2) \nThese tests won't be triggered as the current maximum for a single ./mach try "
                f"perf run is {MAX_PERF_TASKS}. \nIf this was unexpected, please file a bug in Testing :: Performance."
                "\n----------------------------------------------------------------------------------------------\n\n"
            ),
            True,
        ),
        (0, {}, [1, 0, 0, 1], ("No tasks selected"), True),
    ],
)
def test_max_perf_tasks(
    total_tasks,
    options,
    call_counts,
    expected_log_message,
    expected_failure,
):

    with mock.patch("tryselect.selectors.perf.push_to_try") as ptt, mock.patch(
        "tryselect.selectors.perf.print",
    ) as perf_print, mock.patch(
        "tryselect.selectors.perf.LogProcessor.revision",
        new_callable=mock.PropertyMock,
        return_value="revision",
    ), mock.patch(
        "tryselect.selectors.perf.PerfParser.perf_push_to_try",
        new_callable=mock.MagicMock,
    ) as perf_push_to_try_mock, mock.patch(
        "tryselect.selectors.perf.PerfParser.get_perf_tasks"
    ) as get_perf_tasks_mock, mock.patch(
        "tryselect.selectors.perf.PerfParser.get_tasks"
    ) as get_tasks_mock, mock.patch(
        "tryselect.selectors.perf.run_fzf"
    ) as fzf, mock.patch(
        "tryselect.selectors.perf.fzf_bootstrap", return_value=mock.MagicMock()
    ):
        tasks = [f"a-task-{i}" for i in range(total_tasks)]
        get_tasks_mock.return_value = set(tasks)
        get_perf_tasks_mock.return_value = set(tasks), [], []

        PerfParser.push_info.finished_run = not expected_failure

        options["push_to_vcs"] = True
        run(**options)

        assert perf_push_to_try_mock.call_count == 0 if expected_failure else 1
        assert ptt.call_count == call_counts[1]
        assert perf_print.call_count == call_counts[3]
        assert fzf.call_count == 0
        assert perf_print.call_args_list[-1][0][0] == expected_log_message


def test_get_tasks_unions_multiple_queries():
    with mock.patch("tryselect.selectors.perf.run_fzf") as run_fzf_mock:
        run_fzf_mock.side_effect = [
            ["query-a", ["task-a"]],
            ["query-b", ["task-b"]],
        ]

        queries = []
        selected_tasks = PerfParser.get_tasks(
            [], queries, ["'query-a", "'query-b"], {"task-a", "task-b", "task-c"}
        )

        assert selected_tasks == {"task-a", "task-b"}
        assert run_fzf_mock.call_count == 2
        # Each query is forwarded to fzf through the `-f` filter flag.
        assert [call.args[0][-1] for call in run_fzf_mock.call_args_list] == [
            "'query-a",
            "'query-b",
        ]
        assert queries == ["query-a", "query-b"]


def test_show_all_unions_multiple_queries():

    with mock.patch("tryselect.selectors.perf.push_to_try"), mock.patch(
        "tryselect.selectors.perf.print"
    ), mock.patch(
        "tryselect.selectors.perf.LogProcessor.revision",
        new_callable=mock.PropertyMock,
        return_value="revision",
    ), mock.patch(
        "tryselect.selectors.perf.PerfParser.perf_push_to_try",
        new_callable=mock.MagicMock,
    ) as perf_push_to_try_mock, mock.patch(
        "tryselect.selectors.perf.run_fzf"
    ) as run_fzf_mock, mock.patch(
        "tryselect.selectors.perf.fzf_bootstrap", return_value=mock.MagicMock()
    ):
        run_fzf_mock.side_effect = [
            ["query-a", ["task-a"]],
            ["query-b", ["task-b"]],
        ]

        PerfParser.push_info.finished_run = True

        run(show_all=True, query=["'query-a", "'query-b"], push_to_vcs=True)

        assert run_fzf_mock.call_count == 2
        assert perf_push_to_try_mock.call_args.args[0] == {"task-a", "task-b"}


def test_build_category_description():
    base_cmd = ["--preview", '-t "{+f}"']

    with mock.patch("tryselect.selectors.perf.json.dump") as dump:
        PerfParser.build_category_description(base_cmd, "")

        assert dump.call_count == 1
        assert str(base_cmd).count("-d") == 1
        assert str(base_cmd).count("-l") == 1


@pytest.mark.parametrize(
    "options, call_count",
    [
        ({}, [1, 1, 2]),
        ({"show_all": True}, [0, 0, 1]),
    ],
)
def test_preview_description(options, call_count):
    with mock.patch("tryselect.selectors.perf.PerfParser.perf_push_to_try"), mock.patch(
        "tryselect.selectors.perf.fzf_bootstrap"
    ), mock.patch(
        "tryselect.selectors.perf.PerfParser.get_perf_tasks"
    ) as get_perf_tasks, mock.patch(
        "tryselect.selectors.perf.PerfParser.get_tasks"
    ), mock.patch(
        "tryselect.selectors.perf.PerfParser.build_category_description"
    ) as bcd:
        get_perf_tasks.return_value = [], [], []

        run(**options)

        assert bcd.call_count == call_count[0]

    base_cmd = ["--preview", '-t "{+f}"']
    option = base_cmd[base_cmd.index("--preview") + 1].split(" ")
    description, line = None, None
    if call_count[0] == 1:
        PerfParser.build_category_description(base_cmd, "")
        option = base_cmd[base_cmd.index("--preview") + 1].split(" ")
        description = option[option.index("-d") + 1]
        line = "Current line"

    taskfile = option[option.index("-t") + 1]

    with mock.patch("tryselect.selectors.perf_preview.open"), mock.patch(
        "tryselect.selectors.perf_preview.pathlib.Path.open"
    ), mock.patch("tryselect.selectors.perf_preview.json.load") as load, mock.patch(
        "tryselect.selectors.perf_preview.print"
    ) as preview_print:
        load.return_value = {line: "test description"}

        plain_display(taskfile, description, line)

        assert load.call_count == call_count[1]
        assert preview_print.call_count == call_count[2]


@pytest.mark.parametrize(
    "tests, tasks_found, categories_produced",
    [
        (["amazon"], 2, 1),
        (["speedometer2"], 1, 1),
        (["webaudio", "speedometer2"], 3, 2),
        (["webaudio", "glterrain"], 3, 2),
        (["webgl"], 1, 1),
        (["awsy"], 1, 1),
        (["awsy", "glterrain", "amazon"], 4, 3),
        (["awsy", "glterrain", "webgl"], 2, 3),
        (["non-existent"], 0, 0),
    ],
)
def test_test_selection(tests, tasks_found, categories_produced):
    with mock.patch(
        "tryselect.selectors.perfselector.classification.pathlib"
    ), mock.patch(
        "tryselect.selectors.perfselector.classification.json"
    ) as mocked_json, mock.patch(
        "tryselect.selectors.perfselector.classification.ScriptInfo"
    ):

        def mocked_json_load(*args, **kwargs):
            return {
                "suites": {
                    "webgl": {
                        "tests": ["glterrain"],
                    }
                }
            }

        mocked_json.load.side_effect = mocked_json_load

        with category_reset():
            all_tasks = PerfParser.set_categories_for_test(FTG_SAMPLE_PATH, tests)

            assert len(all_tasks) == tasks_found
            assert len(PerfParser.categories) == categories_produced


@pytest.mark.parametrize(
    "tests, tasks_found, categories_produced",
    [
        (["browser_addManyIds.js"], 1, 1),
        (["accessible/tests/browser/performance"], 1, 1),
        (["accessible/tests/browser/performance/browser_addManyIds.js"], 1, 1),
        (["accessibility"], 1, 1),
    ],
)
def test_perftest_test_selection(tests, tasks_found, categories_produced):
    with mock.patch("pathlib.Path.is_file", return_value=True), mock.patch(
        "tryselect.selectors.perfselector.classification.ScriptInfo"
    ) as mock_script_info, mock.patch(
        "mozperftest.argparser.PerftestArgumentParser.parse_known_args"
    ) as mock_parse_args:
        mock_si_instance = mock_script_info.return_value
        mock_si_instance.get.return_value = "accessibility"
        mock_si_instance.script = pathlib.Path(
            "accessible/tests/browser/performance/browser_addManyIds.js"
        )

        class DummyArgs:
            tests = [
                "accessible/tests/browser/performance/browser_addManyIds.js",
            ]

        mock_parse_args.return_value = (DummyArgs(), [])

        with category_reset():
            all_tasks = PerfParser.set_categories_for_test(FTG_SAMPLE_PATH, tests)

            assert len(all_tasks) == tasks_found
            assert len(PerfParser.categories) == categories_produced


def test_unknown_framework():
    PerfParser.get_majority_framework(["unknown"])
    assert PerfParser.push_info.framework == 1


EXPANDED_CATEGORIES = {
    "Critical Desktop Performance linux firefox": {
        "try-config-defaults": {"per-task-rebuild": {"speedometer3": 20}},
    },
    "Benchmarks linux firefox": {
        "try-config-defaults": {},
    },
}


SP3_TASK = "browsertime-benchmark-firefox-speedometer3"


@pytest.mark.parametrize(
    "selected_categories, tasks, try_config_params, expected_rebuild",
    [
        (
            ["Critical Desktop Performance linux firefox"],
            [SP3_TASK],
            {},
            {SP3_TASK: 20},
        ),
        (
            ["Critical Desktop Performance linux firefox"],
            [SP3_TASK],
            {"try_task_config": {"rebuild": 5}},
            5,
        ),
        (
            [
                "Critical Desktop Performance linux firefox",
                "Benchmarks linux firefox",
            ],
            [SP3_TASK, "browsertime-benchmark-firefox-motionmark"],
            {},
            {SP3_TASK: 20},
        ),
    ],
)
def test_category_default_rebuild(
    selected_categories, tasks, try_config_params, expected_rebuild
):
    with category_reset():
        from tryselect.selectors.perfselector.classification import (
            ClassificationProvider,
        )

        PerfParser.categories = ClassificationProvider().categories

        with mock.patch(
            "tryselect.selectors.perf.PerfParser.perf_push_to_try"
        ) as perf_push_to_try_mock, mock.patch(
            "tryselect.selectors.perf.fzf_bootstrap", return_value=mock.MagicMock()
        ), mock.patch(
            "tryselect.selectors.perf.PerfParser.get_perf_tasks"
        ) as get_perf_tasks_mock, mock.patch(
            "tryselect.selectors.perf.PerfParser.get_tasks"
        ), mock.patch(
            "tryselect.selectors.perf.PerfParser.get_majority_framework"
        ), mock.patch(
            "tryselect.selectors.perf.PerfParser.build_category_description"
        ), mock.patch(
            "tryselect.selectors.perf.PerfParser.get_categories",
            return_value=EXPANDED_CATEGORIES,
        ):
            get_perf_tasks_mock.return_value = tasks, selected_categories, []

            run(try_config_params=try_config_params, push_to_vcs=True)

            assert perf_push_to_try_mock.call_count == 1
            actual_try_config = perf_push_to_try_mock.call_args[0][3]
            task_config = (actual_try_config or {}).get("try_task_config", {})
            actual_rebuild = task_config.get("rebuild", 1)
            assert actual_rebuild == expected_rebuild


if __name__ == "__main__":
    mozunit.main()
