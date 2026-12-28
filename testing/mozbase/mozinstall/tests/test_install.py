from pathlib import Path
from unittest.mock import patch

import mozinstall
import mozunit
import pytest


def test_install(tmp_path, installer):
    dest = tmp_path / "install"
    folder = mozinstall.install(installer, dest)
    assert Path(folder) == dest / "firefox"
    assert (dest / "firefox" / "firefox").is_file()


def test_install_url(tmp_path, installer):
    with patch("requests.get") as get:
        response = get.return_value.__enter__.return_value
        response.iter_content.return_value = [Path(installer).read_bytes()]
        folder = mozinstall.install("https://example.org/firefox", tmp_path)
    assert Path(folder) == tmp_path / "firefox"
    assert (Path(folder) / "firefox").is_file()


def test_invalid_source_error(tmp_path):
    for src in [tmp_path / "missing", "file://foo.bar"]:
        with pytest.raises(mozinstall.InvalidSource):
            mozinstall.install(src, tmp_path)


@pytest.mark.parametrize("existing", [True, False])
def test_failed_install(tmp_path, installer, existing):
    dest = tmp_path / "install"
    if existing:
        dest.mkdir()
        (dest / "keep").touch()
    with patch("mozfile.extract", side_effect=OSError("extraction failed")):
        with pytest.raises(mozinstall.InstallError, match="extraction failed"):
            mozinstall.install(installer, dest)
    if existing:
        assert (dest / "keep").exists()
    else:
        assert not dest.exists()


if __name__ == "__main__":
    mozunit.main()
