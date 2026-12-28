# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL was not distributed with this
# file, You can obtain one at http://mozilla.org/MPL/2.0/.

import tempfile

import pytest


def run(
    logger,
    path,
    webdriver_binary,
    webdriver_port,
    webdriver_ws_port,
    suite,
    setting,
    browser_binary=None,
    bugs=None,
    debug=False,
    config=None,
    headless=False,
    addon=None,
    do2fa=False,
    log_level="INFO",
    failure_screenshots_dir=None,
    no_failure_screenshots=None,
    platform_override=None,
):
    with tempfile.TemporaryDirectory(prefix="pytest-") as cache:
        config_plugin = WDConfig()
        result_recorder = ResultRecorder(logger)

        args = [
            "--strict",  # turn warnings into errors
            "-vv",  # show each individual subtest and full failure logs
            "--capture",
            "no",  # enable stdout/stderr from tests
            "--basetemp",
            cache,  # temporary directory
            "--showlocals",  # display contents of variables in local scope
            "-p",
            "no:mozlog",  # use the WPT result recorder
            "--disable-warnings",
            "-rfEs",
            "-p",
            "no:cacheprovider",  # disable state preservation across invocations
            "-o=console_output_style=classic",  # disable test progress bar
            "--browser",
            "firefox",
            "--webdriver-binary",
            webdriver_binary,
            "--webdriver-port",
            webdriver_port,
            "--webdriver-ws-port",
            webdriver_ws_port,
            "--webdriver-log-level",
            log_level,
            "--capture=no",
            "--show-capture=no",
        ]

        if debug:
            args.append("--pdb")

        if headless:
            args.append("--headless")

        if browser_binary:
            args.append("--browser-binary")
            args.append(browser_binary)

        if addon:
            args.append("--addon")
            args.append(addon)

        if do2fa:
            args.append("--do2fa")

        if config:
            args.append("--config")
            args.append(config)

        if failure_screenshots_dir:
            args.append("--failure-screenshots-dir")
            args.append(failure_screenshots_dir)

        if platform_override:
            args.append("--platform-override")
            args.append(platform_override)

        if no_failure_screenshots:
            args.append("--no-failure-screenshots")

        name = (
            "webcompat-interventions" if suite == "interventions" else "smartblock-shims"
        )
        prefix = "with" if setting == "enabled" else "without"
        args.extend(["-m", f"{prefix}_{suite}"])

        if bugs is not None:
            args.extend(["-k", " or ".join(bugs)])

        args.append(path)
        try:
            logger.suite_start([], name=name)
            return pytest.main(args, plugins=[config_plugin, result_recorder]) == 0
        except Exception as e:
            logger.critical(str(e))
            return False
        finally:
            logger.suite_end()


class WDConfig:
    def pytest_addoption(self, parser):
        parser.addoption(
            "--browser-binary", action="store", help="Path to browser binary"
        )
        parser.addoption(
            "--webdriver-binary", action="store", help="Path to webdriver binary"
        )
        parser.addoption(
            "--webdriver-port",
            action="store",
            default="4444",
            help="Port on which to run WebDriver",
        )
        parser.addoption(
            "--webdriver-ws-port",
            action="store",
            default="9222",
            help="Port on which to run WebDriver BiDi websocket",
        )
        parser.addoption(
            "--webdriver-log-level",
            action="store",
            default="INFO",
            help="Log level to use for WebDriver",
        )
        parser.addoption(
            "--browser", action="store", choices=["firefox"], help="Name of the browser"
        )
        parser.addoption(
            "--do2fa",
            action="store_true",
            default=False,
            help="Do two-factor auth live in supporting tests",
        )
        parser.addoption(
            "--failure-screenshots-dir",
            action="store",
            help="Path to save failure screenshots",
        )
        parser.addoption(
            "--no-failure-screenshots",
            action="store_true",
            default=False,
            help="Do not save screenshots on failure",
        )
        parser.addoption(
            "--config",
            action="store",
            help="Path to JSON file containing logins and other settings",
        )
        parser.addoption(
            "--addon",
            action="store",
            help="Path to the webcompat addon XPI to use",
        )
        parser.addoption(
            "--headless", action="store_true", help="Run browser in headless mode"
        )
        parser.addoption(
            "--platform-override",
            action="store",
            choices=["android", "linux", "mac", "windows"],
            help="Override key navigator properties to match the given platform and/or use responsive design mode to mimic the given platform",
        )


class ResultRecorder:
    def __init__(self, logger):
        self.logger = logger

    def pytest_runtest_logreport(self, report):
        if report.passed and report.when == "call":
            self.record_pass(report)
        elif report.failed:
            if report.when != "call":
                self.record_error(report)
            else:
                self.record_fail(report)
        elif report.skipped:
            self.record_skip(report)

    def record_pass(self, report):
        self.record(report.nodeid, "PASS")

    def record_fail(self, report):
        # pytest outputs the stacktrace followed by an error message prefixed
        # with "E   ", e.g.
        #
        #        def test_example():
        #  >         assert "fuu" in "foobar"
        #  > E       AssertionError: assert 'fuu' in 'foobar'
        message = ""
        for line in report.longreprtext.splitlines():
            if line.startswith("E   "):
                message = line[1:].strip()
                break

        self.record(report.nodeid, "FAIL", message=message, stack=report.longrepr)

    def record_error(self, report):
        # error in setup/teardown
        if report.when != "call":
            message = f"{report.when} error"
        self.record(report.nodeid, "ERROR", message, report.longrepr)

    def record_skip(self, report):
        self.record(report.nodeid, "SKIP")

    def record(self, test, status, message=None, stack=None):
        if stack is not None:
            stack = str(stack)
        self.logger.test_start(test)
        self.logger.test_end(
            test=test, status=status, expected="PASS", message=message, stack=stack
        )
