# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL was not distributed with this
# file, You can obtain one at http://mozilla.org/MPL/2.0/.

import shutil
import subprocess
from pathlib import Path

import pytest


@pytest.mark.parametrize("case", ["measurements", "scenario"])
def test_native_browsertime_helpers(case):
    node = shutil.which("node") or shutil.which("nodejs")
    if node is None:
        pytest.skip("Node.js is unavailable")
    subprocess.run([node, str(Path(__file__).with_suffix(".cjs")), case], check=True)


if __name__ == "__main__":
    import mozunit

    mozunit.main()
