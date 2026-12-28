import os
import sys
from unittest import mock

import mozunit
import pytest

# need this so the raptor unit tests can find raptor/raptor classes
here = os.path.abspath(os.path.dirname(__file__))
raptor_dir = os.path.join(os.path.dirname(here), "raptor")
sys.path.insert(0, raptor_dir)

from argparse import ArgumentParser, Namespace

from cmdline import create_parser, default_desktop_binary, verify_options


def test_verify_options(tmp_path):
    args = Namespace(
        app="firefox",
        binary="invalid/path",
        gecko_profile="False",
        page_cycles=1,
        page_timeout=60000,
        debug="True",
        chimera=False,
        browsertime_video=False,
        browsertime_visualmetrics=False,
        fission=True,
        test_bytecode_cache=False,
        webext=False,
        extra_prefs=[],
        benchmark_repository=None,
        benchmark_revision=None,
        benchmark_branch=None,
        post_startup_delay=None,
    )
    parser = ArgumentParser()

    with pytest.raises(SystemExit):
        verify_options(parser, args)

    binary = tmp_path / "firefox"
    binary.touch()
    args.binary = str(binary)
    verify_options(parser, args)  # assert no exception


@mock.patch("perftest.Perftest.build_browser_profile", new=mock.MagicMock())
@pytest.mark.parametrize(
    "args,settings_to_check",
    [
        # Test that post_startup_delay is 30s as expected
        [
            [
                "--test",
                "test-page-1",
                "--binary",
                "invalid/path",
                # This gets set automatically from mach_commands, but is set
                # to False by default in the Perftest class
                "--run-local",
            ],
            [
                ("post_startup_delay", 30000),
                ("run_local", True),
                ("debug_mode", False),
            ],
        ],
        # Test that run_local is false by default
        [
            [
                "--test",
                "test-page-1",
                "--binary",
                "invalid/path",
            ],
            [
                ("post_startup_delay", 30000),
                ("run_local", False),
                ("debug_mode", False),
            ],
        ],
        # Test that debug mode gets set when running locally
        [
            [
                "--test",
                "test-page-1",
                "--binary",
                "invalid/path",
                "--debug-mode",
                "--run-local",
            ],
            [
                ("post_startup_delay", 3000),
                ("run_local", True),
                ("debug_mode", True),
            ],
        ],
        # Test that debug mode doesn't get set when we're not running locally
        [
            [
                "--test",
                "test-page-1",
                "--binary",
                "invalid/path",
                "--debug-mode",
            ],
            [
                ("post_startup_delay", 30000),
                ("run_local", False),
                ("debug_mode", False),
            ],
        ],
    ],
)
def test_perftest_setup_with_args(ConcretePerftest, args, settings_to_check):
    parser = create_parser()
    args = parser.parse_args(args)

    perftest = ConcretePerftest(**vars(args))
    for setting, expected in settings_to_check:
        assert getattr(perftest, setting) == expected


@pytest.mark.parametrize(
    "args, expected",
    [
        [[], []],
        [
            ["--install-extension", "uBlock0@raymondhill.net"],
            ["uBlock0@raymondhill.net"],
        ],
        [
            [
                "--install-extension",
                "uBlock0@raymondhill.net",
                "--install-extension",
                "https://example.com/a.xpi",
            ],
            ["uBlock0@raymondhill.net", "https://example.com/a.xpi"],
        ],
    ],
)
def test_install_extension_arg(args, expected):
    parser = create_parser()
    parsed = parser.parse_args(
        ["--test", "test-page-1", "--binary", "invalid/path"] + args
    )
    assert parsed.install_extensions == expected


@mock.patch("perftest.Perftest.build_browser_profile", new=mock.MagicMock())
def test_install_extension_reaches_config(ConcretePerftest):
    parser = create_parser()
    args = parser.parse_args([
        "--test",
        "test-page-1",
        "--binary",
        "invalid/path",
        "--install-extension",
        "uBlock0@raymondhill.net",
    ])
    perftest = ConcretePerftest(**vars(args))
    assert perftest.config["install_extensions"] == ["uBlock0@raymondhill.net"]


@mock.patch("perftest.Perftest.build_browser_profile", new=mock.MagicMock())
def test_install_extra_extensions_flattens_csv(ConcretePerftest):
    parser = create_parser()
    args = parser.parse_args([
        "--test",
        "test-page-1",
        "--binary",
        "invalid/path",
        # mach try perf forwards multiple extensions as one comma-separated value
        "--install-extension",
        "https://amo/a.xpi,https://amo/b.xpi",
        "--install-extension",
        "https://amo/c.xpi",
    ])
    perftest = ConcretePerftest(**vars(args))
    perftest.profile = mock.MagicMock()
    with mock.patch("condprof.util.download_file", side_effect=lambda url, **kw: url):
        perftest.install_extra_extensions()
    perftest.profile.addons.install.assert_called_once_with([
        "https://amo/a.xpi",
        "https://amo/b.xpi",
        "https://amo/c.xpi",
    ])
    # Each installed addon's details are looked up so its id/version is logged.
    assert perftest.profile.addons.addon_details.call_count == 3


@pytest.mark.parametrize(
    "app,which,expected",
    [
        ("chrome", {"google-chrome": "/opt/bin/chrome"}, "/opt/bin/chrome"),
        (
            "chrome",
            {"google-chrome-stable": "/opt/bin/google-chrome-stable"},
            "/opt/bin/google-chrome-stable",
        ),
        ("chrome", {}, "/usr/bin/google-chrome"),
        ("custom-car", {}, None),
    ],
)
def test_default_desktop_binary(app, which, expected):
    with mock.patch("cmdline.shutil.which", side_effect=which.get):
        with mock.patch("cmdline.os.path.isfile", return_value=True):
            assert default_desktop_binary(app) == expected


def test_default_desktop_binary_not_installed():
    with mock.patch("cmdline.os.path.isfile", return_value=False):
        assert default_desktop_binary("chrome") is None


@pytest.mark.parametrize("flag", ["--perf-profile", "--gecko-profile"])
def test_linux_profiling_options(flag):
    args = create_parser().parse_args([
        "--test",
        "speedometer3",
        "--binary",
        "firefox",
        flag,
    ])
    assert getattr(args, flag[2:].replace("-", "_")) is True


@pytest.mark.parametrize("flag", ["--etw-profile", "--samply-profile"])
def test_unsupported_native_profiling_options(flag):
    with pytest.raises(SystemExit) as exc:
        create_parser().parse_args([
            "--test",
            "speedometer3",
            "--binary",
            "firefox",
            flag,
        ])
    assert exc.value.code == 2


@pytest.mark.parametrize(
    "app", ["geckoview", "refbrow", "fenix", "chrome-m", "cstm-car-m"]
)
def test_unsupported_mobile_application(app):
    with pytest.raises(SystemExit) as exc:
        create_parser().parse_args([
            "--test",
            "speedometer3",
            "--binary",
            "firefox",
            "--app",
            app,
        ])
    assert exc.value.code == 2


@pytest.mark.parametrize(
    "device_args",
    [
        ["--activity", "org.mozilla.Activity"],
        ["--intent", "android.intent.action.MAIN"],
        ["--device-name", "device"],
        ["--installerpath", "/tmp/browser.apk"],
        ["--no-install"],
        ["--disable-perf-tuning"],
    ],
)
def test_unsupported_device_options(device_args):
    with pytest.raises(SystemExit) as exc:
        create_parser().parse_args(
            ["--test", "speedometer3", "--binary", "firefox"] + device_args
        )
    assert exc.value.code == 2


if __name__ == "__main__":
    mozunit.main()
