import mozinstall
import mozunit


def test_is_installer(installer):
    assert mozinstall.is_installer(installer)


def test_invalid_archive(tmp_path):
    archive = tmp_path / "firefox.tar.xz"
    archive.write_text("not an archive")
    assert not mozinstall.is_installer(archive)


if __name__ == "__main__":
    mozunit.main()
