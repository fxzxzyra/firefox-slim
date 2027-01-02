#!/usr/bin/env python

import os

import mozdebug
import mozunit
import pytest

here = os.path.abspath(os.path.dirname(__file__))


@pytest.fixture
def set_debuggers(monkeypatch):
    def set_path(*names):
        dirs = [os.path.join(here, "fake_debuggers", name) for name in names]
        monkeypatch.setenv("PATH", os.pathsep.join(dirs))

    return set_path


@pytest.mark.parametrize(
    "available, first, fallback",
    [
        (("lldb", "cgdb", "gdb"), "gdb", "gdb"),
        (("lldb", "cgdb"), None, "cgdb"),
        (("lldb",), None, "lldb"),
        ((), None, None),
    ],
)
def test_default_debugger_name(set_debuggers, available, first, fallback):
    set_debuggers(*available)
    assert mozdebug.get_default_debugger_name() == first
    search = mozdebug.DebuggerSearch.KeepLooking
    assert mozdebug.get_default_debugger_name(search) == fallback


def test_debugger_arguments(set_debuggers):
    set_debuggers("gdb", "lldb")
    args = ["firefox", "-profile", "test profile"]
    gdb = os.path.join(here, "fake_debuggers", "gdb", "gdb")
    assert mozdebug.prepend_debugger_args(args, None, "-ex 'show args'") == [
        gdb,
        "-ex",
        "show args",
        "-q",
        "--args",
        *args,
    ]
    lldb = os.path.join(here, "fake_debuggers", "lldb", "lldb")
    set_debuggers("gdb")
    assert mozdebug.get_debugger_info(lldb).requiresEscapedArgs
    assert mozdebug.prepend_debugger_args(args, lldb, None) == [lldb, "--", *args]
    assert mozdebug.prepend_debugger_args(args, "lldb", None) is None


def test_no_debugger(set_debuggers):
    set_debuggers()
    assert mozdebug.prepend_debugger_args(["firefox"], None, None) is None


if __name__ == "__main__":
    mozunit.main()
