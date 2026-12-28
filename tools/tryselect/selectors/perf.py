# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL was not distributed with this
# file, You can obtain one at http://mozilla.org/MPL/2.0/.

import copy
import itertools
import json
import os
import pathlib
from contextlib import redirect_stdout
from datetime import datetime, timedelta

import requests
from mach.util import get_state_dir
from mozbuild.base import MozbuildObject
from mozversioncontrol import get_repository_object

from ..lando import get_lando_instance_id
from ..push import generate_try_task_config, push_to_try
from ..util.fzf import (
    FZF_NOT_FOUND,
    build_base_cmd,
    fzf_bootstrap,
    run_fzf,
    setup_tasks_for_fzf,
)
from .compare import CompareParser
from .perfselector.classification import ClassificationProvider
from .perfselector.perfcomparators import get_comparator
from .perfselector.perfpushinfo import PerfPushInfo
from .perfselector.utils import LogProcessor

here = os.path.abspath(os.path.dirname(__file__))
build = MozbuildObject.from_environment(cwd=here)
vcs = get_repository_object(build.topsrcdir)

cache_file = pathlib.Path(get_state_dir(), "try_perf_revision_cache.json")
PREVIEW_SCRIPT = pathlib.Path(
    build.topsrcdir, "tools/tryselect/selectors/perf_preview.py"
)

PERFCOMPARE_BASE_URL = (
    "https://perf.compare/compare-results?"
    "baseRev=%s&newRev=%s&baseRepo=try&newRepo=try&framework=%s"
)
PERFCOMPARE_BASE_URL_LANDO = (
    "https://perf.compare/compare-lando-results?"
    "landoInstance=%s&baseLando=%s&newLando=%s&baseRepo=try&newRepo=try&framework=%s"
)
TREEHERDER_TRY_BASE_URL = "https://treeherder.mozilla.org/jobs?repo=try&revision=%s"
TREEHERDER_TRY_LANDO_BASE_URL = (
    "https://treeherder.mozilla.org/jobs?repo=try&landoInstance=%s&landoCommitID=%s"
)
TREEHERDER_ALERT_TASKS_URL = (
    "https://treeherder.mozilla.org/api/performance/alertsummary-tasks/?id=%s"
)

# Prevent users from running more than 300 tests at once. It's possible, but
# it's more likely that a query is broken and is selecting far too much.
MAX_PERF_TASKS = 600

# Name of the base category with no variants applied to it
BASE_CATEGORY_NAME = "base"


class InvalidCategoryException(Exception):
    """Thrown when a category is found to be invalid.

    See the `PerfParser.run_category_checks()` method for more info.
    """

    pass


class InvalidRegressionDetectorQuery(Exception):
    """Thrown when the detector query produces anything other than 1 task."""

    pass


class PerfParser(CompareParser):
    name = "perf"
    common_groups = ["push", "preset"]
    task_configs = [
        "artifact",
        "browsertime",
        "build-car",
        "disable-pgo",
        "env",
        "extensions",
        "gecko-profile",
        "path",
        "pushdate",
        "rebuild",
    ]

    provider = ClassificationProvider()
    apps = provider.apps
    variants = provider.variants
    suites = provider.suites
    categories = provider.categories

    push_info = PerfPushInfo()

    arguments = [
        [
            ["--show-all", "--full", "--all-tasks"],
            {
                "action": "store_true",
                "default": False,
                "help": "Show all available tasks. Alternatively, --full may be used.",
            },
        ],
        [
            ["--chrome"],
            {
                "action": "store_true",
                "default": False,
                "help": "Show tests available for Chrome-based browsers "
                "(disabled by default).",
            },
        ],
        [
            ["--custom-car"],
            {
                "action": "store_true",
                "default": False,
                "help": "Show tests available for Custom Chromium-as-Release (disabled by default)",
            },
        ],
        [
            ["--live-sites"],
            {
                "action": "store_true",
                "default": False,
                "help": "Run tasks with live sites (if possible). "
                "You can also use the `live-sites` variant.",
            },
        ],
        [
            ["--profile"],
            {
                "action": "store_true",
                "default": False,
                "help": "Run tasks with profiling (if possible). "
                "You can also use the `profiling` variant.",
            },
        ],
        [
            ["--single-run"],
            {
                "action": "store_true",
                "default": False,
                "help": "Run tasks without a comparison",
            },
        ],
        [
            ["-q", "--query"],
            {
                "action": "append",
                "default": [],
                "help": "Query to run in either the perf-category selector, "
                "or the fuzzy selector if --show-all/--full is provided. "
                "Specifying multiple times schedules the union of computed tasks.",
            },
        ],
        [
            ["--detect-changes"],
            {
                "action": "store_true",
                "default": False,
                "help": "Adds a task that detects performance changes using MWU.",
            },
        ],
        [
            ["--comparator"],
            {
                "type": str,
                "default": "BasePerfComparator",
                "help": "Either a path to a file to setup a custom comparison, "
                "or a builtin name. See the Firefox source docs for mach try perf for "
                "examples of how to build your own, along with the interface.",
            },
        ],
        [
            ["--comparator-args"],
            {
                "nargs": "*",
                "type": str,
                "default": [],
                "dest": "comparator_args",
                "help": "Arguments provided to the base, and new revision setup stages "
                "of the comparator.",
                "metavar": "ARG=VALUE",
            },
        ],
        [
            ["--variants"],
            {
                "nargs": "*",
                "type": str,
                "default": [BASE_CATEGORY_NAME],
                "dest": "requested_variants",
                "choices": list(variants.keys()),
                "help": "Select variants to display in the selector from: "
                + ", ".join(list(variants.keys())),
                "metavar": "",
            },
        ],
        [
            ["--apps"],
            {
                "nargs": "*",
                "type": str,
                "default": [],
                "dest": "requested_apps",
                "choices": list(apps.keys()),
                "help": "Select specific applications to target from: "
                + ", ".join(list(apps.keys())),
                "metavar": "",
            },
        ],
        [
            ["--clear-cache"],
            {
                "action": "store_true",
                "default": False,
                "help": "Deletes the try_perf_revision_cache file",
            },
        ],
        [
            ["--alert"],
            {
                "type": str,
                "default": None,
                "help": "Run all tests that produced this alert summary ID "
                "based on the alert summary table in either the alerts view or "
                "the regression bug. The comparison that is produced will be based on "
                "the base revision in your local repository (i.e. the base revision "
                "your patches, if any, are based on). If only specific tests "
                "need to run, use --tests to specify them (e.g. --tests webaudio).",
            },
        ],
        [
            ["--extra-args"],
            {
                "nargs": "*",
                "type": str,
                "default": [],
                "dest": "extra_args",
                "help": "Set the extra args "
                "(e.x, --extra-args verbose post-startup-delay=1)",
                "metavar": "",
            },
        ],
        [
            ["--non-pgo"],
            {
                "action": "store_true",
                "default": False,
                "help": "Use opt/non-pgo builds instead of shippable/pgo builds. "
                "Setting this flag will result in faster try runs.",
            },
        ],
        [
            ["--tests", "-t"],
            {
                "nargs": "*",
                "type": str,
                "default": [],
                "dest": "tests",
                "help": "Select from all tasks that run these specific tests "
                "(e.g. amazon, or speedometer3).",
            },
        ],
    ]

    def get_tasks(base_cmd, queries, query_arg=None, candidate_tasks=None):
        query_args = query_arg if isinstance(query_arg, list) else [query_arg]

        selected_tasks = set()
        for query in query_args or [None]:
            cmd = base_cmd[:]
            if query:
                cmd.extend(["-f", query])

            query_str, tasks = run_fzf(cmd, sorted(candidate_tasks))
            queries.append(query_str)
            selected_tasks |= set(tasks)
        return selected_tasks

    def get_perf_tasks(base_cmd, all_tg_tasks, perf_categories, query=None):
        # Convert the categories to tasks
        selected_tasks = set()
        queries = []

        selected_categories = PerfParser.get_tasks(
            base_cmd, queries, query, perf_categories
        )

        for category, category_info in perf_categories.items():
            if category not in selected_categories:
                continue
            print("Gathering tasks for %s category" % category)

            category_tasks = set()
            for suite in PerfParser.suites:
                # Either perform a query to get the tasks (recommended), or
                # use a hardcoded task list
                suite_queries = category_info["queries"].get(suite)

                category_suite_tasks = set()
                if suite_queries:
                    print(
                        "Executing %s queries: %s" % (suite, ", ".join(suite_queries))
                    )

                    for perf_query in suite_queries:
                        if not category_suite_tasks:
                            # Get all tasks selected with the first query
                            category_suite_tasks |= PerfParser.get_tasks(
                                base_cmd, queries, perf_query, all_tg_tasks
                            )
                        else:
                            # Keep only those tasks that matched in all previous queries
                            category_suite_tasks &= PerfParser.get_tasks(
                                base_cmd, queries, perf_query, category_suite_tasks
                            )

                        if len(category_suite_tasks) == 0:
                            print("Failed to find any tasks for query: %s" % perf_query)
                            break

                    if category_suite_tasks:
                        category_tasks |= category_suite_tasks

            if category_info["tasks"]:
                category_tasks = set(category_info["tasks"]) & all_tg_tasks
                if category_tasks != set(category_info["tasks"]):
                    print(
                        "Some expected tasks could not be found: %s"
                        % ", ".join(category_info["tasks"] - category_tasks)
                    )

            if not category_tasks:
                print("Could not find any tasks for category %s" % category)
            else:
                # Add the new tasks to the currently selected ones
                selected_tasks |= category_tasks

        return selected_tasks, selected_categories, queries

    def _suite_queries(category, suite, variants, apps, requested, non_pgo):
        info = PerfParser.suites[suite]
        allowed = category.get("variant-restrictions", {}).get(suite, info["variants"])
        if any(v not in info["variants"] or v not in allowed for v in variants):
            return {}

        available = set(info["apps"]).intersection(apps)
        available.intersection_update(
            category.get("app-restrictions", {}).get(suite, info["apps"])
        )
        for variant in variants:
            available.intersection_update(PerfParser.variants[variant]["apps"])
        if not available:
            return {}

        queries = [
            *category["query"][suite],
            info.get("query", "!clang 'linux 'shippable"),
        ]
        if non_pgo:
            queries = [
                q.replace("'shippable", "!shippable !nightlyasrelease") for q in queries
            ]
        filters = [PerfParser.variants[v]["query"] for v in variants]
        filters.extend(
            spec["negation"]
            for name, spec in PerfParser.variants.items()
            if name in info["variants"]
            and name not in variants
            and (variants or name not in requested or name not in allowed)
        )

        result = {}
        for app, spec in PerfParser.apps.items():
            if app in available:
                result[app] = [*queries, spec["query"], *filters]

        # The combined category must respect the same browser restrictions.
        combined = [*queries, *filters]
        if "firefox" in available:
            combined.extend(
                spec["negation"]
                for app, spec in PerfParser.apps.items()
                if app in info["apps"] and app not in available
            )
        else:
            combined.append(" | ".join(PerfParser.apps[app]["query"] for app in result))
        result[None] = combined
        return result

    def get_categories(**kwargs):
        """Expand Linux categories for supported apps and variant combinations."""
        requested = set(kwargs.get("requested_variants", [BASE_CATEGORY_NAME]))
        for name, spec in PerfParser.variants.items():
            if spec.get("restriction") and spec["restriction"](**kwargs):
                requested.add(name)
        variants = [
            name for name in PerfParser.variants if not requested or name in requested
        ]
        requested_apps = kwargs.get("requested_apps")
        apps = [
            app
            for app, spec in PerfParser.apps.items()
            if (not requested_apps or app in requested_apps)
            and (not spec.get("restriction") or spec["restriction"](**kwargs))
        ]

        combinations = [
            combo
            for size in range(len(variants) + 1)
            for combo in itertools.combinations(variants, size)
        ]
        categories = {}
        for name, category in PerfParser.categories.items():
            for combination in combinations:
                queries = {}
                for suite in category["query"]:
                    for app, filters in PerfParser._suite_queries(
                        category,
                        suite,
                        combination,
                        apps,
                        requested,
                        kwargs.get("non_pgo", False),
                    ).items():
                        queries.setdefault(app, {})[suite] = filters
                for app, suites in queries.items():
                    label = f"{name} linux"
                    if app:
                        label += f" {app}"
                    if combination:
                        label += " " + "+".join(combination)
                    categories[label] = {
                        "queries": suites,
                        "tasks": category["tasks"],
                        "try-config-defaults": category.get("try-config-defaults", {}),
                        "description": category["description"],
                    }
        return categories

    def _get_common_test_task_substring(tasks):
        """Returns the longest common substring among a set of task labels"""

        def __substrings(task_label):
            return {
                task_label[i:j]
                for j in range(len(task_label) + 1)
                for i in range(j + 1)
            }

        return max(set.intersection(*map(__substrings, tasks)), key=len)

    def set_categories_for_test(full_task_set_path, tests):
        """Parses the full task set to find all tasks that run this test.

        Returns a new category for the test to replace our existing ones.
        """
        print("Searching for requested tests in the generated tasks...")
        with full_task_set_path.open() as f:
            full_task_set = json.load(f)

        all_tasks = set()
        categories = {}
        for test in tests:
            tasks = set()
            found_suite = ""

            for task_label, task_info in full_task_set.items():
                cmds = task_info.get("task", {}).get("payload", {}).get("command", [])
                for suite, suite_info in PerfParser.suites.items():
                    if suite_info["task-specifier"] not in task_label:
                        continue
                    modified_task_label = PerfParser.suites[suite]["task-test-finder"](
                        cmds, task_label, test
                    )
                    if modified_task_label:
                        found_suite = suite
                        all_tasks.add(task_label)
                        tasks.add(modified_task_label)

            if not tasks:
                print(f"Could not find any tasks for test {test}")
                continue

            query = PerfParser._get_common_test_task_substring(tasks)
            categories[test] = {
                "query": {found_suite: [query]},
                "variant-restrictions": {},
                "app-restrictions": {},
                "tasks": [],
                "description": f"Tasks that run the test {test}.",
            }

        PerfParser.categories = categories
        return all_tasks

    def inject_change_detector(base_cmd, all_tasks, selected_tasks):
        query = "'perftest 'mwu 'detect"
        mwu_task = PerfParser.get_tasks(base_cmd, [], query, all_tasks)

        if len(mwu_task) > 1 or len(mwu_task) == 0:
            raise InvalidRegressionDetectorQuery(
                f"Expected 1 task from change detector query, but found {len(mwu_task)}"
            )

        selected_tasks |= set(mwu_task)

    def determine_lando_instance(push_to_vcs=False):
        """Determine the lando instance id that a push will use."""
        return "" if push_to_vcs else get_lando_instance_id(vcs)

    def check_cached_revision(selected_tasks, base_commit=None, push_to_vcs=True):
        """
        If the base_commit parameter does not exist, remove expired cache data.
        Cache data format:
        {
                base_commit[str]: [
                    {
                        "base_revision_treeherder": "2b04563b5",
                        "date": "2023-03-12",
                        "tasks": ["a-task"],
                    },
                    {
                        "base_revision_treeherder": "999998888",
                        "date": "2023-03-12",
                        "tasks": ["b-task"],
                    },
                ]
        }

        The list represents different pushes with different task selections.

        TODO: See if we can request additional tests on a given base revision.

        :param selected_tasks list: The list of tasks selected by the user
        :param base_commit str: The base commit to search
        :return: a tuple (base_revision_treeherder, date) if found, else (None, None))
        """
        today = datetime.now()
        expired_date = (today - timedelta(weeks=2)).strftime("%Y-%m-%d")
        today = today.strftime("%Y-%m-%d")

        if not cache_file.is_file():
            return None

        with cache_file.open("r") as f:
            cache_data = json.load(f)

        # Remove expired cache data
        if base_commit is None:
            for cached_base_commit in list(cache_data):
                if not isinstance(cache_data[cached_base_commit], list):
                    # TODO: Remove in the future, this is for backwards-compatibility
                    # with the previous cache structure
                    cache_data.pop(cached_base_commit)
                else:
                    # Go through the pushes, and expire any that are too old
                    new_pushes = []
                    for push in cache_data[cached_base_commit]:
                        if push["date"] > expired_date:
                            new_pushes.append(push)
                    # If no pushes are left after expiration, expire the base commit
                    if new_pushes:
                        cache_data[cached_base_commit] = new_pushes
                    else:
                        cache_data.pop(cached_base_commit)
            with cache_file.open("w") as f:
                json.dump(cache_data, f, indent=4)

        cached_base_commit = cache_data.get(base_commit, None)
        if cached_base_commit:
            for push in cached_base_commit:
                # Check to make sure that the cache entry uses the same push
                # mechanism to avoid mixing them up
                if (
                    push.get("lando", False) == (not push_to_vcs)
                    and set(selected_tasks) <= set(push["tasks"])
                    and push.get("lando_instance", "")
                    == PerfParser.determine_lando_instance(push_to_vcs)
                ):
                    return push["base_revision_treeherder"]

    def save_revision_treeherder(selected_tasks, base_commit, push_to_vcs):
        """
        Save the base revision of treeherder to the cache.
        See "check_cached_revision" for more information about the data structure.

        :param selected_tasks list: The list of tasks selected by the user
        :param base_commit str: The base commit to save
        :param base_revision_treeherder str: The base revision of treeherder to save
        :return: None
        """
        today = datetime.now().strftime("%Y-%m-%d")
        new_revision = {
            "date": today,
            "tasks": list(selected_tasks),
            "base_revision_treeherder": (
                PerfParser.push_info.base_lando_commit_id
                if not push_to_vcs
                else PerfParser.push_info.base_revision
            ),
            "lando": not push_to_vcs,
            "lando_instance": (
                PerfParser.push_info.lando_instance if not push_to_vcs else ""
            ),
        }

        cache_data = {}

        if cache_file.is_file():
            with cache_file.open("r") as f:
                cache_data = json.load(f)
                cache_data.setdefault(base_commit, []).append(new_revision)
        else:
            cache_data[base_commit] = [new_revision]

        with cache_file.open(mode="w") as f:
            json.dump(cache_data, f, indent=4)

    def setup_try_config(try_config_params, extra_args):
        """
        Setup the try config for a push.

        :param try_config_params dict: The current try config to be modified.
        :param extra_args list: A list of extra options to add to the tasks being run.
        :return: None
        """
        if try_config_params is None:
            try_config_params = {}

        try_config = try_config_params.setdefault("try_task_config", {})
        env = try_config.setdefault("env", {})
        if extra_args:
            args = " ".join(extra_args)
            env["PERF_FLAGS"] = (
                f"{env['PERF_FLAGS']} {args}" if env.get("PERF_FLAGS") else args
            )
        if (
            PerfParser.push_info.base_revision
            or PerfParser.push_info.base_lando_commit_id
        ):
            # Reset updated since we no longer need to worry
            # about failing while we're on a base commit
            env["PERF_BASE_REVISION"] = str(
                PerfParser.push_info.base_lando_commit_id
                or PerfParser.push_info.base_revision
            )

    def get_majority_framework(selected_tasks):
        suite_counts = {suite: 0 for suite in PerfParser.suites.keys()}

        for task in selected_tasks:
            for suite, suite_info in PerfParser.suites.items():
                if suite_info["task-specifier"] in task:
                    suite_counts[suite] += 1
                    break

        if all(value == 0 for value in suite_counts.values()):
            PerfParser.push_info.framework = 1
        else:
            PerfParser.push_info.framework = PerfParser.suites[
                max(suite_counts, key=suite_counts.get)
            ]["framework"]

    def perf_push_to_try(
        selected_tasks,
        selected_categories,
        queries,
        try_config_params,
        dry_run,
        single_run,
        extra_args,
        comparator,
        comparator_args,
        alert_summary_id,
        push_to_vcs,
        metrics,
    ):
        """Perf-specific push to try method.

        This makes use of logic from the CompareParser to do something
        very similar except with log redirection. We get the comparison
        revisions, then use the repository object to update between revisions
        and the LogProcessor for parsing out the revisions that are used
        to build the Perfherder links.
        """
        vcs = get_repository_object(build.topsrcdir)
        compare_commit, current_revision_ref = PerfParser.get_revisions_to_run(
            vcs, None
        )

        # Build commit message, and limit first line to 200 characters
        selected_categories_msg = ", ".join(selected_categories)
        if len(selected_categories_msg) > 200:
            selected_categories_msg = f"{selected_categories_msg[:200]}...\n...{selected_categories_msg[200:]}"
        msg = f"Perf selections={selected_categories_msg} \nQueries={json.dumps(queries, indent=4)}"
        if alert_summary_id:
            msg = f"Perf alert summary id={alert_summary_id}"

        new_commit_message = msg
        base_commit_message = msg

        # Get the comparator to run
        comparator_klass = get_comparator(comparator)
        comparator_obj = comparator_klass(
            vcs, compare_commit, current_revision_ref, comparator_args
        )
        base_comparator = True
        if comparator_klass.__name__ != "BasePerfComparator":
            base_comparator = False

        try:
            # redirect_stdout allows us to feed each line into
            # a processor that we can use to catch the revision
            # while providing real-time output
            log_processor = LogProcessor()

            # Push the base revision first. This lets the new revision appear
            # first in the Treeherder view, and it also lets us enhance the new
            # revision with information about the base run.
            if base_comparator:
                # Don't cache the base revision when a custom comparison is being performed
                # since the base revision is now unique and not general to all pushes
                if not push_to_vcs:
                    PerfParser.push_info.base_lando_commit_id = (
                        PerfParser.check_cached_revision(
                            selected_tasks,
                            compare_commit,
                            push_to_vcs,
                        )
                    )
                    base_run_flag = PerfParser.push_info.base_lando_commit_id
                else:
                    PerfParser.push_info.base_revision = (
                        PerfParser.check_cached_revision(
                            selected_tasks, compare_commit, push_to_vcs
                        )
                    )
                    base_run_flag = PerfParser.push_info.base_revision

            if not (dry_run or single_run or base_run_flag):
                # Setup the base revision, and try config. This lets us change the options
                # we run the tests with through the PERF_FLAGS environment variable.
                base_extra_args = list(extra_args)
                base_try_config_params = copy.deepcopy(try_config_params)
                comparator_obj.setup_base_revision(base_extra_args)
                PerfParser.setup_try_config(
                    base_try_config_params, base_extra_args
                )

                # When pushing to lando, capturing the log can trigger failures
                # if the user has not logged in yet
                if not push_to_vcs:
                    # XXX Figure out if we can use the `again` selector in some way
                    # Right now we would need to modify it to be able to do this.
                    # XXX Fix up the again selector for the perf selector (if it makes sense to)
                    push_data = push_to_try(
                        "perf-again",
                        f"{base_commit_message}",
                        metrics,
                        try_task_config=generate_try_task_config(
                            "fuzzy", selected_tasks, params=base_try_config_params
                        ),
                        stage_changes=False,
                        dry_run=dry_run,
                        write_task_config=False,
                        closed_tree=False,
                        allow_log_capture=True,
                        push_to_vcs=False,
                    )

                    if not push_data or "lando_job_id" not in push_data:
                        return

                    lando_instance = push_data["lando_instance"]
                    lando_commit_id = push_data["lando_job_id"]
                    if not lando_instance or not lando_commit_id:
                        return

                    PerfParser.push_info.lando_instance = lando_instance
                    PerfParser.push_info.base_lando_commit_id = lando_commit_id
                else:
                    with redirect_stdout(log_processor):
                        push_to_try(
                            "perf-again",
                            f"{base_commit_message}",
                            metrics,
                            try_task_config=generate_try_task_config(
                                "fuzzy", selected_tasks, params=base_try_config_params
                            ),
                            stage_changes=False,
                            dry_run=dry_run,
                            write_task_config=False,
                            closed_tree=False,
                            allow_log_capture=True,
                            push_to_vcs=True,
                        )

                    PerfParser.push_info.base_revision = log_processor.revision

                if base_comparator:
                    PerfParser.save_revision_treeherder(
                        selected_tasks, compare_commit, push_to_vcs
                    )

                comparator_obj.teardown_base_revision()

            new_extra_args = list(extra_args)
            comparator_obj.setup_new_revision(new_extra_args)
            PerfParser.setup_try_config(try_config_params, new_extra_args)

            if not push_to_vcs:
                push_data = push_to_try(
                    "perf",
                    f"{new_commit_message}",
                    metrics,
                    # XXX Figure out if changing `fuzzy` to `perf` will break something
                    try_task_config=generate_try_task_config(
                        "fuzzy", selected_tasks, params=try_config_params
                    ),
                    stage_changes=False,
                    dry_run=dry_run,
                    write_task_config=False,
                    closed_tree=False,
                    allow_log_capture=True,
                    push_to_vcs=False,
                )
                if not push_data or "lando_job_id" not in push_data:
                    return

                lando_instance = push_data["lando_instance"]
                lando_commit_id = push_data["lando_job_id"]
                if not lando_instance and not lando_commit_id:
                    return

                PerfParser.push_info.lando_instance = lando_instance
                PerfParser.push_info.new_lando_commit_id = lando_commit_id
            else:
                with redirect_stdout(log_processor):
                    push_to_try(
                        "perf",
                        f"{new_commit_message}",
                        metrics,
                        # XXX Figure out if changing `fuzzy` to `perf` will break something
                        try_task_config=generate_try_task_config(
                            "fuzzy", selected_tasks, params=try_config_params
                        ),
                        stage_changes=False,
                        dry_run=dry_run,
                        write_task_config=False,
                        closed_tree=False,
                        allow_log_capture=True,
                        push_to_vcs=True,
                    )

                PerfParser.push_info.new_revision = log_processor.revision

        finally:
            comparator_obj.teardown()

    def _apply_category_defaults(
        selected_categories, categories, try_config_params, selected_tasks=None
    ):
        """Apply category rebuild defaults unless the user already passed --rebuild.

        Categories can define per-task-rebuild to give different retrigger counts
        to different tests within the same push (e.g. more runs for SP3 than for
        jetstream). If no per-task counts are defined, falls back to a single scalar
        from try-config-defaults. If the user selected multiple categories with
        conflicting scalar defaults we warn and leave rebuild at 1.
        """
        if try_config_params is not None and (
            try_config_params.get("try_task_config", {}).get("rebuild") is not None
        ):
            return try_config_params

        # Per-task rebuild takes priority over scalar defaults. Collect all
        # patterns from every selected category and map each task to its count.
        per_task_patterns = {}
        for cat in selected_categories:
            per_task_patterns.update(
                categories
                .get(cat, {})
                .get("try-config-defaults", {})
                .get("per-task-rebuild", {})
            )

        if per_task_patterns and selected_tasks:
            per_task_rebuild = {}
            for task in selected_tasks:
                for pattern, count in per_task_patterns.items():
                    if pattern in task:
                        per_task_rebuild[task] = count
                        break
            if any(v > 1 for v in per_task_rebuild.values()):
                if try_config_params is None:
                    try_config_params = {}
                try_config_params.setdefault("try_task_config", {})["rebuild"] = (
                    per_task_rebuild
                )
            return try_config_params

        # No per-task patterns, fall back to a single rebuild count for all tasks.
        default_rebuilds = {
            categories.get(cat, {}).get("try-config-defaults", {}).get("rebuild", 1)
            for cat in selected_categories
        }
        if len(default_rebuilds) > 1:
            print(
                "\nMultiple categories with different rebuild defaults were selected. "
                "Defaulting to 1 rebuild. Use --rebuild to set an explicit count.\n"
            )
        elif default_rebuilds != {1}:
            rebuild = default_rebuilds.pop()
            if try_config_params is None:
                try_config_params = {}
            try_config_params.setdefault("try_task_config", {})["rebuild"] = rebuild
        return try_config_params

    def run(
        update=False,
        show_all=False,
        parameters=None,
        try_config_params=None,
        dry_run=False,
        single_run=False,
        query=None,
        detect_changes=False,
        rebuild=1,
        clear_cache=False,
        push_to_vcs=False,
        full_task_graph=True,
        **kwargs,
    ):
        # Setup fzf
        fzf = fzf_bootstrap(update)

        if not fzf:
            print(FZF_NOT_FOUND)
            return

        if clear_cache:
            print(f"Removing cached {cache_file} file")
            cache_file.unlink(missing_ok=True)

        all_tasks, cache_dir = setup_tasks_for_fzf(
            not dry_run,
            parameters,
            full=full_task_graph,
            disable_target_task_filter=False,
        )
        base_cmd = build_base_cmd(
            fzf,
            preview_script=PREVIEW_SCRIPT,
        )
        full_task_set = pathlib.Path(cache_dir, "full_task_set")

        if kwargs.get("tests"):
            all_tasks = PerfParser.set_categories_for_test(
                full_task_set, kwargs.get("tests")
            )
            if not all_tasks:
                print("Could not find any tasks for the requested tests")
                return

        # Perform the selection, then push to try and return the revisions
        queries = []
        selected_categories = []
        alert_summary_id = kwargs.get("alert")
        if alert_summary_id:
            alert_tasks = requests.get(
                TREEHERDER_ALERT_TASKS_URL % alert_summary_id,
                headers={"User-Agent": "mozilla-central"},
            )
            if alert_tasks.status_code != 200:
                print(
                    "\nFailed to obtain tasks from alert due to:\n"
                    f"Alert ID: {alert_summary_id}\n"
                    f"Status Code: {alert_tasks.status_code}\n"
                    f"Response Message: {alert_tasks.json()}\n"
                )
                alert_tasks.raise_for_status()
            alert_tasks = set([task for task in alert_tasks.json()["tasks"] if task])
            selected_tasks = alert_tasks & set(all_tasks)
            if not selected_tasks:
                raise Exception("Alert ID has no task to run.")
            elif len(selected_tasks) != len(alert_tasks):
                print(
                    "\nAll the tasks of the Alert Summary couldn't be found in the taskgraph.\n"
                    f"Not exist tasks: {alert_tasks - set(all_tasks)}\n"
                )
        elif not show_all:
            # Expand the categories first
            categories = PerfParser.get_categories(**kwargs)
            PerfParser.build_category_description(base_cmd, categories)

            selected_tasks, selected_categories, queries = PerfParser.get_perf_tasks(
                base_cmd, all_tasks, categories, query=query
            )
        else:
            selected_tasks = PerfParser.get_tasks(base_cmd, queries, query, all_tasks)

        if len(selected_tasks) == 0:
            print("No tasks selected")
            return

        if selected_categories:
            try_config_params = PerfParser._apply_category_defaults(
                selected_categories, categories, try_config_params, selected_tasks
            )

        total_task_count = len(selected_tasks) * rebuild
        if total_task_count > MAX_PERF_TASKS:
            print(
                "\n\n----------------------------------------------------------------------------------------------\n"
                f"You have selected {total_task_count} total test runs! (selected tasks({len(selected_tasks)}) * rebuild"
                f" count({rebuild}) \nThese tests won't be triggered as the current maximum for a single ./mach try "
                f"perf run is {MAX_PERF_TASKS}. \nIf this was unexpected, please file a bug in Testing :: Performance."
                "\n----------------------------------------------------------------------------------------------\n\n"
            )
            return

        if detect_changes:
            PerfParser.inject_change_detector(base_cmd, all_tasks, selected_tasks)

        PerfParser.get_majority_framework(selected_tasks)
        PerfParser.perf_push_to_try(
            selected_tasks,
            selected_categories,
            queries,
            try_config_params,
            dry_run,
            single_run,
            kwargs.get("extra_args", []),
            kwargs.get("comparator", "BasePerfComparator"),
            kwargs.get("comparator_args", []),
            alert_summary_id,
            push_to_vcs,
            kwargs.get("metrics"),
        )

    def run_category_checks():
        # XXX: Add a jsonschema check for the category definition
        # Make sure the queries don't specify variants in them
        variant_queries = {
            suite: [
                PerfParser.variants[variant]["query"]
                for variant in suite_info.get(
                    "variants", list(PerfParser.variants.keys())
                )
            ]
            + [
                PerfParser.variants[variant]["negation"]
                for variant in suite_info.get(
                    "variants", list(PerfParser.variants.keys())
                )
            ]
            for suite, suite_info in PerfParser.suites.items()
        }

        for category, category_info in PerfParser.categories.items():
            for suite, query in category_info["query"].items():
                if len(variant_queries[suite]) == 0:
                    # This suite has no variants
                    continue
                if any(any(v in q for q in query) for v in variant_queries[suite]):
                    raise InvalidCategoryException(
                        f"The '{category}' category suite query for '{suite}' "
                        f"uses a variant in it's query '{query}'."
                        "If you don't want a particular variant use the "
                        "`variant-restrictions` field in the category."
                    )

        return True

    def build_category_description(base_cmd, categories):
        descriptions = {}

        for category in categories:
            if categories[category].get("description"):
                descriptions[category] = categories[category].get("description")

        description_file = pathlib.Path(
            get_state_dir(), "try_perf_categories_info.json"
        )
        with description_file.open("w") as f:
            json.dump(descriptions, f, indent=4)

        preview_option = base_cmd.index("--preview") + 1
        base_cmd[preview_option] = (
            base_cmd[preview_option] + f' -d "{description_file}" -l "{{}}"'
        )

        for idx, cmd in enumerate(base_cmd):
            if "--preview-window" in cmd:
                base_cmd[idx] += ":wrap"


def run(**kwargs):
    # Make sure the categories are following
    # the rules we've setup
    PerfParser.run_category_checks()
    PerfParser.check_cached_revision([])
    PerfParser.run(
        profile=kwargs
        .get("try_config_params", {})
        .get("try_task_config", {})
        .get("gecko-profile", False),
        rebuild=kwargs
        .get("try_config_params", {})
        .get("try_task_config", {})
        .get("rebuild", 1),
        **kwargs,
    )

    if not PerfParser.push_info.finished_run:
        return

    # Provide link to perfherder for comparisons now
    if not kwargs.get("single_run", False) and not kwargs.get("dry_run", False):
        perfcompare_url = (
            PERFCOMPARE_BASE_URL % PerfParser.push_info.get_perfcompare_settings()
        )
        if not kwargs.get("push_to_vcs"):
            perfcompare_url = (
                PERFCOMPARE_BASE_URL_LANDO
                % PerfParser.push_info.get_perfcompare_settings_lando()
            )

        print(
            "\n!!!NOTE!!!\n You'll be able to find a performance comparison here "
            "once the tests are complete (the autodetected framework selection may not "
            f"show all of your tests):\n {perfcompare_url}\n"
        )

        print("\n*******************************************************")
        print("*          2 commits/try-runs were created...         *")
        print("*******************************************************")

        original_try_url = TREEHERDER_TRY_BASE_URL % PerfParser.push_info.base_revision
        local_change_try_url = (
            TREEHERDER_TRY_BASE_URL % PerfParser.push_info.new_revision
        )
        if not kwargs.get("push_to_vcs"):
            original_try_url = TREEHERDER_TRY_LANDO_BASE_URL % (
                PerfParser.push_info.lando_instance,
                PerfParser.push_info.base_lando_commit_id,
            )
            local_change_try_url = TREEHERDER_TRY_LANDO_BASE_URL % (
                PerfParser.push_info.lando_instance,
                PerfParser.push_info.new_lando_commit_id,
            )
        print(f"Base revision's try run: {original_try_url}")
        print(f"Local revision's try run: {local_change_try_url}\n")

    print(
        "If you need any help, you can find us in the #perf-help Matrix channel:\n"
        "https://matrix.to/#/#perf-help:mozilla.org\n"
    )
    print(
        "For more information on the performance tests, see our PerfDocs here:\n"
        "https://firefox-source-docs.mozilla.org/testing/perfdocs/"
    )
