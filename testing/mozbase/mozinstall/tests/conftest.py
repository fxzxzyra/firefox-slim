import shutil

import pytest


@pytest.fixture(params=["xztar", "zip"])
def installer(tmp_path, request):
    folder = tmp_path / "source" / "firefox"
    folder.mkdir(parents=True)
    binary = folder / "firefox"
    binary.write_text("#!/bin/sh\n")
    binary.chmod(0o755)
    return shutil.make_archive(
        str(tmp_path / "installer"), request.param, folder.parent, folder.name
    )
