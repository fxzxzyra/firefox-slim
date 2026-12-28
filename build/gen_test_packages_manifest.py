#!/usr/bin/python
#
# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL was not distributed with this
# file, You can obtain one at http://mozilla.org/MPL/2.0/.

import json
from argparse import ArgumentParser

PACKAGE_SPECIFIED_HARNESSES = [
    "condprof",
    "cppunittest",
    "mochitest",
    "reftest",
    "xpcshell",
    "web-platform",
    "talos",
    "raptor",
    "awsy",
    "jittest",
    "jsreftest",
    "perftests",
    "fuzztest",
]

# GTest is packaged only when built.
TEST_ARCHIVES = PACKAGE_SPECIFIED_HARNESSES + ["gtest"]


def parse_args():
    parser = ArgumentParser(
        description="Generate a test_packages.json file to tell automation which harnesses "
        "require which test packages."
    )
    parser.add_argument(
        "--common",
        required=True,
        action="store",
        dest="tests_common",
        help='Name of the "common" archive, a package to be used by all harnesses.',
    )
    parser.add_argument(
        "--jsshell",
        required=True,
        action="store",
        dest="jsshell",
        help="Name of the jsshell zip.",
    )
    for harness in TEST_ARCHIVES:
        parser.add_argument(
            f"--{harness}", dest=harness, help=f"Name of the {harness} archive."
        )
    parser.add_argument(
        "--dest-file",
        required=True,
        action="store",
        dest="destfile",
        help="Path to the output file to be written.",
    )
    return parser.parse_args()


def generate_package_data(args):
    requirements = {
        name: [args.tests_common] for name in ["common", "mozbase", *TEST_ARCHIVES]
    }

    if args.jittest:
        requirements["jittest"].append(args.jsshell)
    if args.jsreftest and args.reftest:
        requirements["jsreftest"].append(args.reftest)
    if args.condprof:
        requirements["common"].append(args.condprof)

    for harness in TEST_ARCHIVES:
        archive = getattr(args, harness)
        if archive:
            requirements[harness].append(archive)
            if args.condprof and harness != "condprof":
                requirements[harness].append(args.condprof)
    return requirements


if __name__ == "__main__":
    args = parse_args()
    packages_data = generate_package_data(args)
    with open(args.destfile, "w") as of:
        json.dump(packages_data, of, indent=4)
