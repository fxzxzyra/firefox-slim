from pathlib import Path

import mozinstall
import mozunit


def test_uninstall(tmp_path, installer):
    folder = mozinstall.install(installer, tmp_path / "install")
    mozinstall.uninstall(folder)
    assert not Path(folder).exists()


if __name__ == "__main__":
    mozunit.main()
