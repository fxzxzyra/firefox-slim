# Any copyright is dedicated to the Public Domain.
# https://creativecommons.org/publicdomain/zero/1.0/

import os

import mozunit
from mozfile import which


def test_which(monkeypatch, tmp_path):
    monkeypatch.chdir(tmp_path)
    bindir = tmp_path / "bin"
    bindir.mkdir()
    monkeypatch.setenv("PATH", str(bindir))

    for path in (bindir / "foo", bindir / "baz.exe", tmp_path / "baz"):
        path.touch(mode=0o755)
    (bindir / "file").touch(mode=0o644)

    assert which("foo") == str(bindir / "foo")
    assert which("baz") is None
    assert which("baz.exe") == str(bindir / "baz.exe")
    assert which("file") is None
    assert which("file", mode=os.F_OK) == str(bindir / "file")
    assert which("baz", extra_search_dirs=[str(tmp_path)]) == str(tmp_path / "baz")
    assert which("foo", path=[str(tmp_path), str(bindir)]) == str(bindir / "foo")


if __name__ == "__main__":
    mozunit.main()
