from pathlib import Path

import mozinstall
import mozunit
import pytest


def test_get_binary(tmp_path, installer):
    folder = mozinstall.install(installer, tmp_path / "install")
    binary = mozinstall.get_binary(folder, "firefox")
    assert Path(binary) == Path(folder) / "firefox"


def test_get_binary_error(tmp_path):
    with pytest.raises(mozinstall.InvalidBinary):
        mozinstall.get_binary(tmp_path, "firefox")


if __name__ == "__main__":
    mozunit.main()
