# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL was not distributed with this file,
# You can obtain one at http://mozilla.org/MPL/2.0/.

import argparse
import configparser
import os
import sys

import mozlog

from mozversion import errors

INI_DATA_MAPPING = (("application", "App"), ("platform", "Build"))


def get_version(binary=None):
    """Read application.ini and platform.ini beside the resolved executable.

    With no binary argument, read both files from the current directory.
    """
    if binary:
        if not os.path.exists(binary):
            raise OSError(f"Binary path does not exist: {binary}")
        path = os.path.dirname(os.path.realpath(binary))
    else:
        path = os.getcwd()

    logger = mozlog.get_default_logger(component="mozversion")
    if not logger:
        logger = mozlog.unstructured.getLogger("mozversion")

    info = {}
    name_map = {
        "codename": "display_name",
        "milestone": "version",
        "sourcerepository": "repository",
        "sourcestamp": "changeset",
    }
    for prefix, section in INI_DATA_MAPPING:
        filename = os.path.join(path, f"{prefix}.ini")
        config = configparser.RawConfigParser()
        try:
            with open(filename) as fp:
                config.read_file(fp)
        except FileNotFoundError:
            raise errors.LocalAppNotFoundError(path) from None
        except OSError:
            logger.warning(f"Unable to read {filename}")
            continue

        for key, value in config.items(section):
            name = name_map.get(key, key).lower()
            info[f"{prefix}_{name}"] = value or None

    if not info.get("application_display_name"):
        info["application_display_name"] = info.get("application_name")

    for key, value in sorted(info.items()):
        if value:
            logger.info(f"{key}: {value}")
    return info


def cli(args=None):
    parser = argparse.ArgumentParser(
        description="Display version information for Mozilla applications"
    )
    parser.add_argument("--binary", help="path to the application binary")
    mozlog.commandline.add_logging_group(
        parser, include_formatters=mozlog.commandline.TEXT_FORMATTERS
    )

    args = parser.parse_args(args)

    mozlog.commandline.setup_logging("mozversion", args, {"mach": sys.stdout})

    get_version(binary=args.binary)


if __name__ == "__main__":
    cli()
