# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL was not distributed with this
# file, You can obtain one at http://mozilla.org/MPL/2.0/.

import os
import shutil
import subprocess
import tempfile
import unittest
from pathlib import Path
from unittest import mock

from mozversioncontrol import GitRepository, HgRepository, JujutsuRepository


class TestFileCommands(unittest.TestCase):
    def repository(self, cls, root):
        repo = object.__new__(cls)
        repo.path = root
        repo._version = "6.9"
        repo._run = mock.Mock()
        return repo

    def test_empty_paths(self):
        for cls in (GitRepository, HgRepository, JujutsuRepository):
            with self.subTest(repository=cls):
                repo = self.repository(cls, os.getcwd())
                repo.add_remove_files()
                repo.forget_add_remove_files()
                repo._run.assert_not_called()

    def test_paths_are_separate_arguments(self):
        with tempfile.TemporaryDirectory() as root:
            paths = [Path(root) / "a space", Path(root) / "unicode-π"]
            for cls in (GitRepository, HgRepository, JujutsuRepository):
                with self.subTest(repository=cls):
                    repo = self.repository(cls, root)
                    expected = (
                        ["a space", "unicode-π"]
                        if cls is JujutsuRepository
                        else [str(p) for p in paths]
                    )
                    for method in (repo.add_remove_files, repo.forget_add_remove_files):
                        repo._run.reset_mock()
                        method(*paths)
                        repo._run.assert_called_once()
                        self.assertEqual(list(repo._run.call_args.args[-2:]), expected)

    def test_errors_propagate(self):
        for cls in (GitRepository, HgRepository, JujutsuRepository):
            with self.subTest(repository=cls):
                repo = self.repository(cls, os.getcwd())
                error = subprocess.CalledProcessError(2, ["vcs", "file-command"])
                repo._run.side_effect = error
                for method in (repo.add_remove_files, repo.forget_add_remove_files):
                    with self.assertRaises(subprocess.CalledProcessError) as raised:
                        method(Path(os.getcwd()) / "file")
                    self.assertIs(raised.exception, error)


class QuietGitRepository(GitRepository):
    def _run(self, *args, **kwargs):
        kwargs.setdefault("stderr", subprocess.PIPE)
        return super()._run(*args, **kwargs)


@unittest.skipUnless(
    shutil.which("git"), "Git is required for repository integration tests"
)
class TestGitFileCommands(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory(prefix="vcs-file-commands-")
        self.addCleanup(temp.cleanup)
        self.root = Path(temp.name)
        self.env = {k: v for k, v in os.environ.items() if not k.startswith("GIT_")}
        self.env.update(GIT_CONFIG_GLOBAL=os.devnull, GIT_CONFIG_NOSYSTEM="1")
        self.git("init", "-q")
        self.git("config", "user.name", "Repository test")
        self.git("config", "user.email", "repository-test@example.invalid")
        (self.root / "seed").write_text("seed")
        (self.root / ".gitignore").write_text("ignored.txt\n")
        self.git("add", "seed", ".gitignore")
        self.git("commit", "-qm", "Initial test state")
        self.repo = QuietGitRepository(self.root)
        self.repo._env = self.env

    def git(self, *args):
        return subprocess.run(
            ["git", *args],
            cwd=self.root,
            env=self.env,
            check=True,
            stdout=subprocess.PIPE,
            stderr=subprocess.PIPE,
            encoding="utf-8",
        ).stdout

    def staged(self, *options):
        output = self.git("diff", "--cached", "--name-only", "-z", *options)
        return {path for path in output.split("\0") if path}

    def test_stage_and_unstage_paths(self):
        paths = ["a space.txt", "unicode-π.txt", "a'quote.txt"]
        for name in paths:
            (self.root / name).write_text(name)
        self.repo.add_remove_files(*(self.root / p for p in paths))
        self.assertEqual(self.staged(), set(paths))
        self.repo.forget_add_remove_files(*(self.root / p for p in paths))
        self.assertEqual(self.staged(), set())
        self.assertTrue(all((self.root / p).is_file() for p in paths))

    def test_empty_paths_preserve_index(self):
        (self.root / "staged").write_text("staged")
        (self.root / "untracked").write_text("untracked")
        self.repo.add_remove_files(self.root / "staged")
        self.repo.add_remove_files()
        self.repo.forget_add_remove_files()
        self.assertEqual(self.staged(), {"staged"})
        self.assertTrue((self.root / "untracked").is_file())

    def test_deleted_path(self):
        (self.root / "seed").unlink()
        self.repo.add_remove_files(self.root / "seed")
        self.assertEqual(self.staged("--diff-filter=D"), {"seed"})

    def test_force_ignored_path(self):
        target = self.root / "ignored.txt"
        target.write_text("ignored")
        with self.assertRaises(subprocess.CalledProcessError):
            self.repo.add_remove_files(target)
        self.assertEqual(self.staged(), set())
        self.repo.add_remove_files(target, force=True)
        self.assertEqual(self.staged(), {"ignored.txt"})

    def test_missing_path_error(self):
        with self.assertRaises(subprocess.CalledProcessError):
            self.repo.add_remove_files(self.root / "missing")
        self.assertEqual(self.staged(), set())


if __name__ == "__main__":
    from mozunit import main

    main()
