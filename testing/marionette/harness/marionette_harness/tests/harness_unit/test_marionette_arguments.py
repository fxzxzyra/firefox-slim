# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL was not distributed with this
# file, You can obtain one at http://mozilla.org/MPL/2.0/.

import unittest

import mozunit
import pytest

from marionette_harness.runtests import MarionetteArguments, MarionetteTestRunner


@pytest.mark.parametrize("socket_timeout", ["A", "10", "1B-", "1C2", "44.35"])
def test_parse_arg_socket_timeout(socket_timeout):
    argv = ["marionette", "--socket-timeout", socket_timeout]
    parser = MarionetteArguments()

    def _is_float_convertible(value):
        try:
            float(value)
            return True
        except ValueError:
            return False

    if not _is_float_convertible(socket_timeout):
        with pytest.raises(SystemExit) as ex:
            parser.parse_args(args=argv)
        assert ex.value.code == 2
    else:
        args = parser.parse_args(args=argv)
        assert hasattr(args, "socket_timeout") and args.socket_timeout == float(
            socket_timeout
        )


@pytest.mark.parametrize(
    "arg_name, arg_dest, arg_value, expected_value",
    [
        ("app-arg", "app_args", "samplevalue", ["samplevalue"]),
        ("symbols-path", "symbols_path", "samplevalue", "samplevalue"),
        ("gecko-log", "gecko_log", "samplevalue", "samplevalue"),
        ("app", "app", "samplevalue", "samplevalue"),
    ],
)
def test_parsing_optional_arguments(
    mach_parsed_kwargs, arg_name, arg_dest, arg_value, expected_value
):
    parser = MarionetteArguments()
    parsed_args = parser.parse_args(["--" + arg_name, arg_value])
    result = vars(parsed_args)
    assert result.get(arg_dest) == expected_value
    mach_parsed_kwargs[arg_dest] = result[arg_dest]
    runner = MarionetteTestRunner(**mach_parsed_kwargs)
    built_kwargs = runner._build_kwargs()
    assert built_kwargs[arg_dest] == expected_value


@pytest.mark.parametrize(
    "arg_name, arg_dest, arg_value, expected_value",
    [
        ("adb", "adb_path", "samplevalue", "samplevalue"),
        ("avd", "avd", "samplevalue", "samplevalue"),
        ("avd-home", "avd_home", "samplevalue", "samplevalue"),
        ("package", "package_name", "samplevalue", "samplevalue"),
    ],
)
def test_parse_opt_args_emulator(
    mach_parsed_kwargs, arg_name, arg_dest, arg_value, expected_value
):
    parser = MarionetteArguments()
    parsed_args = parser.parse_args(["--" + arg_name, arg_value])
    result = vars(parsed_args)
    assert result.get(arg_dest) == expected_value
    mach_parsed_kwargs[arg_dest] = result[arg_dest]
    mach_parsed_kwargs["emulator"] = True
    runner = MarionetteTestRunner(**mach_parsed_kwargs)
    built_kwargs = runner._build_kwargs()
    assert built_kwargs[arg_dest] == expected_value


@pytest.mark.parametrize(
    "argv, expected_value",
    [
        ([], None),
        (["--tag=tag"], ["tag"]),
        (["--tag", "tag"], ["tag"]),
        (["--tag", "tag", "--tag=tag2"], ["tag", "tag2"]),
    ],
)
def test_parse_arg_tag(argv, expected_value):
    parser = MarionetteArguments()
    args = parser.parse_args(args=argv)

    assert args.test_tags == expected_value


def test_utility_path_reaches_loaded_test(
    mach_parsed_kwargs, mock_marionette, monkeypatch, tmp_path
):
    from marionette_harness import MarionetteTestCase

    tools = tmp_path / "test utilities"
    tools.mkdir()
    (tools / "fixture-tool").touch()
    monkeypatch.chdir(tmp_path)
    args = MarionetteArguments().parse_args(["--utility-path", "test utilities"])
    mach_parsed_kwargs["utility_path"] = args.utility_path
    runner = MarionetteTestRunner(**mach_parsed_kwargs)
    assert "utility_path" not in runner._build_kwargs()

    test_file = tmp_path / "test_utility.py"
    test_file.write_text(
        "from pathlib import Path\n"
        "from marionette_harness import MarionetteTestCase\n"
        "class UtilityTest(MarionetteTestCase):\n"
        "    def test_tool(self):\n"
        "        tool = Path(self.utility_path) / 'fixture-tool'\n"
        "        self.assertTrue(tool.is_absolute())\n"
        "        self.assertTrue(tool.is_file())\n"
    )
    suite = unittest.TestSuite()
    MarionetteTestCase.add_tests_to_suite(
        "test_utility",
        str(test_file),
        suite,
        unittest.TestLoader(),
        mock_marionette,
        runner.fixtures,
        runner.testvars,
        **runner.test_kwargs,
    )
    assert suite.countTestCases() == 1
    result = suite.run(unittest.TestResult())
    assert result.wasSuccessful(), (result.errors, result.failures)


if __name__ == "__main__":
    mozunit.main("-p", "no:terminalreporter", "--log-tbpl=-", "--capture", "no")
