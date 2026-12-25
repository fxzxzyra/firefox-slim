# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL was not distributed with this
# file, You can obtain one at http://mozilla.org/MPL/2.0/.

import sys
import tarfile
import unittest
from shutil import rmtree, which
from tempfile import mkdtemp
from unittest import mock
from zipfile import ZipFile

import mozunit
import pytest

from mozbuild.action.package import main as package_main


class TestPackageAction(unittest.TestCase):
    def setUp(self):
        self.tmpdir = mkdtemp()

    def tearDown(self):
        rmtree(self.tmpdir)

    def _tar_argv(self, version):
        with mock.patch("subprocess.check_output", return_value=version):
            with mock.patch("subprocess.call", return_value=0) as call:
                package_main([
                    "--format",
                    "TAR",
                    "--cwd",
                    self.tmpdir,
                    "--pkg-dir",
                    "firefox",
                    "--basename",
                    "firefox",
                    "--tar",
                    "tar",
                ])
        return call.call_args.args[0]

    def test_tar_gnu(self):
        self.assertEqual(
            self._tar_argv("tar (GNU tar) 1.35\n"),
            [
                "tar",
                "-c",
                "--owner=0",
                "--group=0",
                "--numeric-owner",
                "--exclude=.mkdir.done",
                "--mode=go-w",
                "-f",
                "-",
                "firefox",
            ],
        )

    def test_tar_bsd(self):
        self.assertEqual(
            self._tar_argv("bsdtar 3.5.3 - libarchive 3.5.3\n"),
            [
                "tar",
                "-c",
                "--owner=0",
                "--group=0",
                "--numeric-owner",
                "--exclude=.mkdir.done",
                "-f",
                "-",
                "firefox",
            ],
        )


@pytest.mark.parametrize(
    "format,suffix,extra,tools",
    [
        ("TAR", ".tar", [], ["tar"]),
        ("TGZ", ".tar.gz", [], ["tar", "gzip"]),
        ("XZ", ".tar.xz", [], ["tar", "xz"]),
        ("XZ", ".tar.xz", ["--strong-compression"], ["tar", "xz"]),
        ("BZ2", ".tar.bz2", [], ["tar", "bzip2"]),
        ("BZ2", ".tar.bz2", ["--app-name", "firefox"], ["tar", "bzip2"]),
        ("ZIP", ".zip", [], []),
    ],
)
@pytest.mark.parametrize("absolute_output", [False, True])
def test_archive_contents(tmp_path, format, suffix, extra, tools, absolute_output):
    if any(which(tool) is None for tool in tools):
        pytest.skip("Required archive tool unavailable")

    package = tmp_path / "firefox"
    package.mkdir()
    payloads = {
        "usr/bin/firefox": b"main executable",
        "usr/lib64/firefox/libxul.so": b"private runtime\x00\xff",
        "usr/libexec/firefox/plugin-container": b"child executable",
        "usr/share/firefox/distribution/extensions/test.xpi": b"distribution addon",
    }
    executables = {"usr/bin/firefox", "usr/libexec/firefox/plugin-container"}
    for name, payload in payloads.items():
        path = package / name
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_bytes(payload)
        path.chmod(0o755 if name in executables else 0o644)
    (package / ".mkdir.done").touch()
    output = tmp_path / "output"
    package_dir = "." if "--app-name" in extra else "firefox"
    result = package_main([
        "--format",
        format,
        "--cwd",
        str(tmp_path),
        "--pkg-dir",
        package_dir,
        "--basename",
        "firefox",
        "--output-dir",
        str(output) if absolute_output else "output",
        *extra,
    ])
    assert result == 0

    archive_path = output / ("firefox" + suffix)
    if format == "ZIP":
        with ZipFile(archive_path) as archive:
            files = {name for name in archive.namelist() if not name.endswith("/")}
            assert files == {"firefox/" + name for name in payloads}
            for name, payload in payloads.items():
                member = archive.getinfo("firefox/" + name)
                assert bool((member.external_attr >> 16) & 0o111) == (
                    name in executables
                )
                assert archive.read(member) == payload
    else:
        with tarfile.open(archive_path) as archive:
            files = [member for member in archive if not member.isdir()]
            assert {member.name for member in files} == {
                "firefox/" + name for name in payloads
            }
            for name, payload in payloads.items():
                member = archive.getmember("firefox/" + name)
                assert member.uid == member.gid == 0
                assert bool(member.mode & 0o111) == (name in executables)
                assert archive.extractfile(member).read() == payload


@pytest.mark.parametrize("compressed", [False, True])
def test_tar_failure(tmp_path, compressed):
    if compressed and which("gzip") is None:
        pytest.skip("Required archive tool unavailable")
    tar = tmp_path / "failing-tar"
    tar.write_text(
        '#!/bin/sh\n'
        'if [ "$1" = "--version" ]; then\n'
        '  echo "tar (GNU tar)"\n'
        'else\n'
        '  exit 7\n'
        'fi\n'
    )
    tar.chmod(0o755)
    result = package_main([
        "--format",
        "TGZ" if compressed else "TAR",
        "--cwd",
        str(tmp_path),
        "--pkg-dir",
        "firefox",
        "--basename",
        "firefox",
        "--tar",
        str(tar),
    ])
    assert result != 0


def test_compressor_failure(tmp_path, monkeypatch):
    tar = which("tar")
    if tar is None:
        pytest.skip("Required archive tool unavailable")
    (tmp_path / "firefox").mkdir()
    compressor = tmp_path / "gzip"
    compressor.write_text(
        f"#!{sys.executable}\n"
        "import sys\n"
        "sys.stdin.buffer.read()\n"
        "raise SystemExit(11)\n"
    )
    compressor.chmod(0o755)
    monkeypatch.setenv("PATH", str(tmp_path))
    result = package_main([
        "--format",
        "TGZ",
        "--cwd",
        str(tmp_path),
        "--pkg-dir",
        "firefox",
        "--basename",
        "firefox",
        "--tar",
        tar,
    ])
    assert result != 0


if __name__ == "__main__":
    mozunit.main()
