# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL was not distributed with this
# file, You can obtain one at http://mozilla.org/MPL/2.0/.

import sys
from unittest.mock import patch

import mozunit
import pytest

from condprof import check_install


@pytest.mark.parametrize("in_ci", [False, True])
def test_install_local_packages_together(tmp_path, in_ci):
    if in_ci:
        (tmp_path / "mozfile").mkdir()
    with patch.object(check_install, "TOPDIR", str(tmp_path)), patch.dict(
        sys.modules, {"arsenic": None}
    ), patch.object(check_install.subprocess, "check_call") as install:
        assert check_install.install_reqs()
    local = "ci.txt" if in_ci else "local.txt"
    install.assert_called_once_with(
        [
            sys.executable,
            "-m",
            "pip",
            "install",
            "--no-cache-dir",
            "--isolated",
            "-r",
            str(tmp_path / "requirements" / "base.txt"),
            "-r",
            str(tmp_path / "requirements" / local),
        ],
        cwd=str(tmp_path),
    )


def test_existing_dependencies_do_not_install():
    with patch.dict(sys.modules, {"arsenic": object()}), patch.object(
        check_install.subprocess, "check_call"
    ) as install:
        assert not check_install.install_reqs()
    install.assert_not_called()


if __name__ == "__main__":
    mozunit.main()
