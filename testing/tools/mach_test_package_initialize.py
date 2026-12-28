# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL was not distributed with this
# file, You can obtain one at http://mozilla.org/MPL/2.0/.

import json
import os
import sys
from functools import cached_property, partial

SEARCH_PATHS = [
    "gtest",
    "marionette/client",
    "marionette/harness",
    "mochitest",
    "mozbase/manifestparser",
    "mozbase/mozcrash",
    "mozbase/mozdebug",
    "mozbase/mozfile",
    "mozbase/mozgeckoprofiler",
    "mozbase/mozhttpd",
    "mozbase/mozinfo",
    "mozbase/mozinstall",
    "mozbase/mozleak",
    "mozbase/mozlog",
    "mozbase/moznetwork",
    "mozbase/mozprocess",
    "mozbase/mozprofile",
    "mozbase/mozproxy",
    "mozbase/mozrunner",
    "mozbase/mozscreenshot",
    "mozbase/mozserve",
    "mozbase/mozshellutil",
    "mozbase/mozsystemmonitor",
    "mozbase/moztest",
    "mozbase/mozversion",
    "reftest",
    "tools/mach",
    "tools/mozterm",
    "tools/geckoprocesstypes_generator",
    "tools/six",
    "tools/wptserve",
    "web-platform",
    "web-platform/tests/tools/wptrunner",
    "xpcshell",
]


CATEGORIES = {
    "testing": {
        "short": "Testing",
        "long": "Run tests.",
        "priority": 30,
    },
    "devenv": {
        "short": "Development Environment",
        "long": "Set up and configure your development environment.",
        "priority": 20,
    },
    "misc": {
        "short": "Potpourri",
        "long": "Potent potables and assorted snacks.",
        "priority": 10,
    },
    "disabled": {
        "short": "Disabled",
        "long": "The disabled commands are hidden by default. Use -v to display them. "
        "These commands are unavailable for your current context, "
        'run "mach <command>" to see why.',
        "priority": 0,
    },
}


def ancestors(path):
    """Emit the parent directories of a path."""
    while path:
        yield path
        newpath = os.path.dirname(path)
        if newpath == path:
            break
        path = newpath


class TestPackage:
    def __init__(self, root):
        self.topdir = self.package_root = root
        self.bin_dir = os.path.join(root, "bin")
        self.certs_dir = os.path.join(root, "certs")
        self.module_dir = os.path.join(root, "modules")

    @cached_property
    def mozharness_config(self):
        for directory in ancestors(self.package_root):
            config = os.path.join(directory, "logs", "localconfig.json")
            if os.path.isfile(config):
                with open(config, "rb") as source:
                    return json.load(source)
        return {}

    @cached_property
    def mozharness_workdir(self):
        config = self.mozharness_config
        if config:
            return os.path.join(config["base_work_dir"], config["work_dir"])
        return self.package_root

    def activate_mozharness_venv(self):
        if not self.mozharness_config:
            return

        from mach.site import PythonVirtualenv, activate_virtualenv

        venv = os.path.join(
            self.mozharness_workdir,
            self.mozharness_config.get("virtualenv_path", "venv"),
        )
        if not os.path.isdir(venv):
            print(f"No mozharness virtualenv detected at '{venv}'.")
            return

        env = PythonVirtualenv(venv)
        activate_virtualenv(env)
        sys.executable = env.python_path

    @cached_property
    def application_directories(self):
        from mozrunner.utils import get_application_directories

        with open(os.path.join(self.package_root, "mozinfo.json")) as source:
            return partial(get_application_directories, build_info=json.load(source))

    @cached_property
    def firefox_bin(self):
        search_paths = []

        # Check for a mozharness setup
        config = self.mozharness_config
        if config and "binary_path" in config:
            return config["binary_path"]
        elif config:
            search_paths.append(os.path.join(self.mozharness_workdir, "application"))

        # Check for test-stage setup
        dist_bin = os.path.join(os.path.dirname(self.package_root), "bin")
        if os.path.isdir(dist_bin):
            search_paths.append(dist_bin)

        import mozinstall

        for path in search_paths:
            try:
                return mozinstall.get_binary(path, "firefox")
            except mozinstall.InvalidBinary:
                continue

    @staticmethod
    def normalize_test_path(test_root, path):
        if os.path.isabs(path) or os.path.exists(path):
            return os.path.normpath(os.path.abspath(path))

        for parent in ancestors(test_root):
            test_path = os.path.join(parent, path)
            if os.path.exists(test_path):
                return os.path.normpath(os.path.abspath(test_path))
        # Not a valid path? Return as is and let test harness deal with it
        return path


def initialize(test_package_root, args=()):
    test_package_root = os.path.abspath(test_package_root)

    sys.path[0:0] = [os.path.join(test_package_root, path) for path in SEARCH_PATHS]
    import mach.main
    from mach.command_util import MachCommandReference, load_commands_from_spec

    # Centralized registry of available mach commands
    MACH_COMMANDS = {
        "gtest": MachCommandReference("gtest/mach_test_package_commands.py"),
        "marionette-test": MachCommandReference(
            "marionette/mach_test_package_commands.py"
        ),
        "mochitest": MachCommandReference("mochitest/mach_test_package_commands.py"),
        "reftest": MachCommandReference("reftest/mach_test_package_commands.py"),
        "mach-commands": MachCommandReference(
            "tools/mach/mach/commands/commandinfo.py"
        ),
        "mach-debug-commands": MachCommandReference(
            "tools/mach/mach/commands/commandinfo.py"
        ),
        "mach-completion": MachCommandReference(
            "tools/mach/mach/commands/commandinfo.py"
        ),
        "web-platform-tests": MachCommandReference(
            "web-platform/mach_test_package_commands.py"
        ),
        "wpt": MachCommandReference("web-platform/mach_test_package_commands.py"),
        "xpcshell-test": MachCommandReference("xpcshell/mach_test_package_commands.py"),
    }

    package = TestPackage(test_package_root)

    def populate_context(key=None):
        if key is None:
            return None
        return getattr(package, key)

    mach = mach.main.Mach(os.getcwd(), is_test_package=True)
    mach.populate_context_handler = populate_context

    for category, meta in CATEGORIES.items():
        mach.define_category(category, meta["short"], meta["long"], meta["priority"])

    # Depending on which test zips were extracted,
    # the command module might not exist
    load_commands_from_spec(MACH_COMMANDS, test_package_root, missing_ok=True)

    return mach
