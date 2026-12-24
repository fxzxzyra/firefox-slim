# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL was not distributed with this
# file, You can obtain one at http://mozilla.org/MPL/2.0/.


import unittest
from types import SimpleNamespace

import pytest
from mozunit import main

from gecko_taskgraph.util.attributes import (
    get_expiration,
    match_run_on_projects,
    match_run_on_repo_type,
)


@pytest.mark.parametrize(
    "project,level,policy,expected",
    [
        ("mozilla-release", "3", None, "1 year"),
        ("mozilla-release", "3", "medium", "90 days"),
        ("try", "1", None, "1 day"),
        ("try", "1", "medium", "3 days"),
        ("autoland", "3", None, "28 days"),
        ("autoland", "3", "medium", "14 days"),
    ],
)
def test_expiration_policy(project, level, policy, expected):
    config = SimpleNamespace(
        params={"project": project, "level": level},
        graph_config={
            "expiration-policy": {
                "by-project": {
                    "mozilla-release": {"default": "1 year", "medium": "90 days"},
                    "default": {
                        "by-level": {
                            "1": {"default": "1 day", "medium": "3 days"},
                            "default": {"default": "28 days", "medium": "14 days"},
                        }
                    },
                }
            }
        },
    )
    actual = (
        get_expiration(config) if policy is None else get_expiration(config, policy)
    )
    assert actual == expected


class MatchRunOnProjects(unittest.TestCase):
    def test_empty(self):
        self.assertFalse(match_run_on_projects({"project": "birch"}, []))

    def test_all(self):
        self.assertTrue(match_run_on_projects({"project": "birch"}, ["all"]))
        self.assertTrue(match_run_on_projects({"project": "larch"}, ["all"]))
        self.assertTrue(match_run_on_projects({"project": "autoland"}, ["all"]))
        self.assertTrue(match_run_on_projects({"project": "mozilla-central"}, ["all"]))
        self.assertTrue(match_run_on_projects({"project": "mozilla-beta"}, ["all"]))
        self.assertTrue(match_run_on_projects({"project": "mozilla-release"}, ["all"]))

    def test_release(self):
        self.assertFalse(
            match_run_on_projects({"project": "birch", "level": "3"}, ["release"])
        )
        self.assertTrue(
            match_run_on_projects({"project": "larch", "level": "3"}, ["release"])
        )
        self.assertFalse(
            match_run_on_projects({"project": "autoland", "level": "3"}, ["release"])
        )
        self.assertTrue(
            match_run_on_projects(
                {"project": "mozilla-central", "level": "3"}, ["release"]
            )
        )
        self.assertTrue(
            match_run_on_projects(
                {"project": "mozilla-beta", "level": "3"}, ["release"]
            )
        )
        self.assertTrue(
            match_run_on_projects(
                {"project": "mozilla-release", "level": "3"}, ["release"]
            )
        )
        self.assertTrue(
            match_run_on_projects(
                {"project": "firefox", "level": "3", "head_ref": "refs/heads/main"},
                ["release"],
            )
        )
        self.assertFalse(
            match_run_on_projects(
                {"project": "firefox", "level": "1", "head_ref": "refs/heads/main"},
                ["release"],
            )
        )

    def test_integration(self):
        self.assertFalse(match_run_on_projects({"project": "birch"}, ["integration"]))
        self.assertFalse(match_run_on_projects({"project": "larch"}, ["integration"]))
        self.assertTrue(match_run_on_projects({"project": "autoland"}, ["integration"]))
        self.assertFalse(
            match_run_on_projects({"project": "mozilla-central"}, ["integration"])
        )
        self.assertFalse(
            match_run_on_projects({"project": "mozilla-beta"}, ["integration"])
        )
        self.assertFalse(
            match_run_on_projects({"project": "mozilla-integration"}, ["integration"])
        )

    def test_combo(self):
        self.assertTrue(
            match_run_on_projects(
                {"project": "birch", "level": "3"}, ["release", "birch", "maple"]
            )
        )
        self.assertTrue(
            match_run_on_projects(
                {"project": "larch", "level": "3"}, ["release", "birch", "maple"]
            )
        )
        self.assertTrue(
            match_run_on_projects(
                {"project": "maple", "level": "3"}, ["release", "birch", "maple"]
            )
        )
        self.assertFalse(
            match_run_on_projects(
                {"project": "autoland", "level": "3"}, ["release", "birch", "maple"]
            )
        )
        self.assertTrue(
            match_run_on_projects(
                {"project": "mozilla-central", "level": "3"},
                ["release", "birch", "maple"],
            )
        )
        self.assertTrue(
            match_run_on_projects(
                {"project": "mozilla-beta", "level": "3"}, ["release", "birch", "maple"]
            )
        )
        self.assertTrue(
            match_run_on_projects(
                {"project": "mozilla-release", "level": "3"},
                ["release", "birch", "maple"],
            )
        )
        self.assertTrue(match_run_on_projects({"project": "birch"}, ["birch", "trunk"]))


@pytest.mark.parametrize(
    "repo_type,run_on_repo_types,expected",
    (
        ("hg", ["hg"], True),
        ("hg", [], False),
        ("hg", ["all"], True),
        ("git", ["git", "hg"], True),
        ("git", ["hg"], False),
    ),
)
def test_match_run_on_repo_type(repo_type, run_on_repo_types, expected):
    assert match_run_on_repo_type(repo_type, run_on_repo_types) == expected


if __name__ == "__main__":
    main()
