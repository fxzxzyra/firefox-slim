#!/usr/bin/env python
# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL was not distributed with this
# file, You can obtain one at http://mozilla.org/MPL/2.0/.

# run-tests.py -- Python harness for GDB SpiderMonkey support

import os
import shlex
import subprocess
import sys
from concurrent.futures import FIRST_COMPLETED, ThreadPoolExecutor, as_completed, wait

# From this directory:
import progressbar


# An instance of this class collects the lists of passing, failing, and
# timing-out tests, runs the progress bar, and prints a summary at the end.
class Summary:
    class SummaryBar(progressbar.ProgressBar):
        def __init__(self, limit):
            super().__init__("", limit, 24)

        def start(self):
            self.label = "[starting           ]"
            self.update(0)

        def counts(self, run, failures, timeouts):
            passed = run - failures - timeouts
            self.label = f"[{passed:4}|{failures:4}|{timeouts:4}|{run:4}]"
            self.update(run)

    def __init__(self, num_tests):
        self.run = 0
        self.failures = []
        self.timeouts = []
        if not OPTIONS.hide_progress:
            self.bar = Summary.SummaryBar(num_tests)

    # Progress bar control.
    def start(self):
        if not OPTIONS.hide_progress:
            self.bar.start()

    def update(self):
        if not OPTIONS.hide_progress:
            self.bar.counts(self.run, len(self.failures), len(self.timeouts))

    def interleave_output(self, show):
        if not OPTIONS.hide_progress:
            self.bar.clear()
        show(sys.stdout)
        self.update()

    def record(self, test):
        if OPTIONS.show_output:
            self.interleave_output(test.show_output)
        if test.returncode is None:
            self.timeouts.append(test)
        elif test.returncode:
            self.failures.append(test)
        self.run += 1
        self.update()

    def finish(self):
        if not OPTIONS.hide_progress:
            self.bar.finish()

        for label, tests in (("failed", self.failures), ("timed out", self.timeouts)):
            if tests:
                print(f"tests {label}:")
                for test in tests:
                    test.show(sys.stdout)

        unsuccessful = self.failures + self.timeouts
        if OPTIONS.worklist:
            with open(OPTIONS.worklist, "w", encoding="utf-8") as out:
                for test in unsuccessful:
                    print(test.name, file=out)
        if OPTIONS.write_failures:
            with open(OPTIONS.write_failures, "w", encoding="utf-8") as out:
                for test in unsuccessful:
                    test.show(out)
        if unsuccessful:
            sys.exit(2)


class Test:
    def __init__(self, path):
        self.test_path = path
        # test.name is the name of the test relative to the top of the test
        # directory. This is what we use to report failures and timeouts,
        # and when writing test lists.
        self.name = os.path.relpath(self.test_path, OPTIONS.testdir)

        self.stdout = ""
        self.stderr = ""
        self.returncode = None

    def cmd(self):
        testlibdir = os.path.normpath(
            os.path.join(OPTIONS.testdir, "..", "lib-for-tests")
        )
        return [
            OPTIONS.gdb_executable,
            "-nw",  # Don't create a window (unnecessary?)
            "-nx",  # Don't read .gdbinit.
            "--ex",
            "add-auto-load-safe-path %s" % (OPTIONS.bindir,),
            "--ex",
            "set env LD_LIBRARY_PATH %s" % (OPTIONS.bindir,),
            "--ex",
            "file %s" % (os.path.join(OPTIONS.bindir, "gdb-tests"),),
            "--eval-command",
            "python testlibdir=%r" % (testlibdir,),
            "--eval-command",
            "python testscript=%r" % (self.test_path,),
            "--eval-command",
            "python exec(open(%r).read())" % os.path.join(testlibdir, "catcher.py"),
        ]

    def run(self):
        try:
            result = subprocess.run(
                self.cmd(),
                stdin=subprocess.DEVNULL,
                capture_output=True,
                timeout=OPTIONS.timeout,
            )
            self.returncode = result.returncode
        except subprocess.TimeoutExpired as error:
            result = error
        self.stdout = (result.stdout or b"").decode("utf-8", errors="replace")
        self.stderr = (result.stderr or b"").decode("utf-8", errors="replace")
        return self

    def show_cmd(self, out):
        out.write(f"Command: {shlex.join(self.cmd())}\n")

    def show_output(self, out):
        if self.stdout:
            out.write("Standard output:")
            out.write("\n" + self.stdout + "\n")
        if self.stderr:
            out.write("Standard error:")
            out.write("\n" + self.stderr + "\n")

    def show(self, out):
        out.write(self.name + "\n")
        if OPTIONS.write_failure_output:
            self.show_cmd(out)
            self.show_output(out)
            if self.returncode is None:
                print("GDB timed out", file=out)
            else:
                print(f"GDB exit code: {self.returncode}", file=out)


def find_tests(dir, substring=None):
    ans = []
    for dirpath, _, filenames in os.walk(dir):
        if dirpath == ".":
            continue
        for filename in filenames:
            if not filename.endswith(".py"):
                continue
            test = os.path.join(dirpath, filename)
            if substring is None or substring in os.path.relpath(test, dir):
                ans.append(test)
    return ans


def build_test_exec(builddir):
    subprocess.check_call(["make"], cwd=builddir)


def run_tests(paths, summary):
    # Keep output on the main thread and only submit tests ready to start.
    with ThreadPoolExecutor(max_workers=OPTIONS.workercount) as pool:
        pending = set()
        for path in paths:
            if len(pending) == OPTIONS.workercount:
                done, pending = wait(pending, return_when=FIRST_COMPLETED)
                for future in done:
                    summary.record(future.result())
            test = Test(path)
            if OPTIONS.show_cmd:
                summary.interleave_output(test.show_cmd)
            pending.add(pool.submit(test.run))
        for future in as_completed(pending):
            summary.record(future.result())


OPTIONS = None


def main(argv):
    global OPTIONS
    script_path = os.path.abspath(__file__)
    script_dir = os.path.dirname(script_path)

    # OBJDIR is a standalone SpiderMonkey build directory. This is where we
    # find the SpiderMonkey shared library to link against.
    #
    # The [TESTS] optional arguments are paths of test files relative
    # to the GDB tests directory.
    from optparse import OptionParser

    op = OptionParser(usage="%prog [options] OBJDIR [TESTS...]")
    op.add_option(
        "-s",
        "--show-cmd",
        dest="show_cmd",
        action="store_true",
        help="show GDB shell command run",
    )
    op.add_option(
        "-o",
        "--show-output",
        dest="show_output",
        action="store_true",
        help="show output from GDB",
    )
    op.add_option(
        "-x",
        "--exclude",
        dest="exclude",
        action="append",
        help="exclude given test dir or path",
    )
    op.add_option(
        "-t",
        "--timeout",
        dest="timeout",
        type=float,
        default=150.0,
        help="set test timeout in seconds",
    )
    op.add_option(
        "-j",
        "--worker-count",
        dest="workercount",
        type=int,
        help="Run [WORKERCOUNT] tests at a time",
    )
    op.add_option(
        "--no-progress",
        dest="hide_progress",
        action="store_true",
        help="hide progress bar",
    )
    op.add_option(
        "--worklist",
        dest="worklist",
        metavar="FILE",
        help="Read tests to run from [FILE] (or run all if [FILE] not found);\n"
        "write failures back to [FILE]",
    )
    op.add_option(
        "-r",
        "--read-tests",
        dest="read_tests",
        metavar="FILE",
        help="Run test files listed in [FILE]",
    )
    op.add_option(
        "-w",
        "--write-failures",
        dest="write_failures",
        metavar="FILE",
        help="Write failing tests to [FILE]",
    )
    op.add_option(
        "--write-failure-output",
        dest="write_failure_output",
        action="store_true",
        help="With --write-failures=FILE, additionally write the output of failed "
        "tests to [FILE]",
    )
    op.add_option(
        "--gdb",
        dest="gdb_executable",
        metavar="EXECUTABLE",
        default="gdb",
        help="Run tests with [EXECUTABLE], rather than plain 'gdb'.",
    )
    op.add_option(
        "--testdir",
        dest="testdir",
        default=os.path.join(script_dir, "tests"),
        help="Find tests in [TESTDIR].",
    )
    op.add_option(
        "--builddir", dest="builddir", help="Build test executable from [BUILDDIR]."
    )
    op.add_option("--bindir", dest="bindir", help="Run test executable from [BINDIR].")
    (OPTIONS, args) = op.parse_args(argv)
    if len(args) < 1:
        op.error("missing OBJDIR argument")
    OPTIONS.objdir = os.path.abspath(args[0])

    test_args = args[1:]

    if OPTIONS.workercount is None:
        OPTIONS.workercount = os.cpu_count() or 1
    elif OPTIONS.workercount < 1:
        op.error("--worker-count must be positive")

    # Compute defaults for OPTIONS.builddir and OPTIONS.bindir now, since we've
    # computed OPTIONS.objdir.
    if not OPTIONS.builddir:
        OPTIONS.builddir = os.path.join(OPTIONS.objdir, "js", "src", "gdb")
    if not OPTIONS.bindir:
        OPTIONS.bindir = os.path.join(OPTIONS.objdir, "dist", "bin")

    test_set = set()

    # All the various sources of test names accumulate.
    if test_args:
        for arg in test_args:
            test_set.update(find_tests(OPTIONS.testdir, arg))
    for filename in (OPTIONS.worklist, OPTIONS.read_tests):
        if not filename:
            continue
        try:
            with open(filename, encoding="utf-8") as source:
                for line in source:
                    name = line.rstrip("\n")
                    if name:
                        test_set.add(os.path.join(OPTIONS.testdir, name))
        except FileNotFoundError as err:
            if filename != OPTIONS.worklist:
                op.error(str(err))
            test_set.update(find_tests(OPTIONS.testdir))
        except OSError as err:
            op.error(str(err))

    # If none of the above options were passed, and no tests were listed
    # explicitly, use the complete set.
    if not test_args and not OPTIONS.worklist and not OPTIONS.read_tests:
        test_set = set(find_tests(OPTIONS.testdir))

    if OPTIONS.exclude:
        exclude_set = set()
        for exclude in OPTIONS.exclude:
            exclude_set.update(find_tests(OPTIONS.testdir, exclude))
        test_set -= exclude_set

    if not test_set:
        sys.stderr.write("No tests found matching command line arguments.\n")
        sys.exit(1)

    summary = Summary(len(test_set))

    # Build the test executable from all the .cpp files found in the test
    # directory tree.
    try:
        build_test_exec(OPTIONS.builddir)
    except subprocess.CalledProcessError as err:
        sys.stderr.write("Error building test executable: %s\n" % (err,))
        sys.exit(1)

    # Run the tests.
    try:
        summary.start()
        run_tests(sorted(test_set), summary)
        summary.finish()
    except OSError as err:
        sys.stderr.write("Error running tests: %s\n" % (err,))
        sys.exit(1)

    sys.exit(0)


if __name__ == "__main__":
    main(sys.argv[1:])
