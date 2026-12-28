# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL was not distributed with this file,
# You can obtain one at http://mozilla.org/MPL/2.0/.

import os
import tarfile
import tempfile
import zipfile
from contextlib import suppress
from optparse import OptionParser

import mozfile
import requests


class InstallError(Exception):
    """Thrown when installation fails. Includes traceback if available."""


class InvalidBinary(Exception):
    """Thrown when the binary cannot be found after the installation."""


class InvalidSource(Exception):
    """Thrown when the specified source is not a recognized file type."""


def get_binary(path, app_name):
    """Return the resolved path of the application binary in an installation."""
    name = app_name.lower()
    for root, _, files in os.walk(path):
        for filename in files:
            if filename.lower() == name:
                return os.path.realpath(os.path.join(root, filename))
    raise InvalidBinary(f'"{path}" does not contain a valid binary.')


def is_installer(src):
    """Return whether a local file is a ZIP or tar archive."""
    return os.path.isfile(src) and (zipfile.is_zipfile(src) or tarfile.is_tarfile(src))


def install(src, dest):
    """Extract a local archive or URL and return the installation directory."""
    if isinstance(src, str) and "://" in src:
        try:
            with tempfile.NamedTemporaryFile() as archive:
                with requests.get(src, stream=True) as response:
                    response.raise_for_status()
                    for chunk in response.iter_content(chunk_size=16 * 1024):
                        archive.write(chunk)
                archive.flush()
                return install(archive.name, dest)
        except (requests.RequestException, InvalidSource) as exc:
            raise InvalidSource(f"{src} is not a valid installer file ({exc})") from exc

    if not is_installer(src):
        raise InvalidSource(f"{src} is not a valid installer file")

    dest = os.path.realpath(dest)
    created = not os.path.exists(dest)
    if created:
        os.makedirs(dest)
    try:
        return mozfile.extract(os.path.realpath(src), dest)[0]
    except BaseException as exc:
        if created:
            with suppress(OSError):
                mozfile.remove(dest)
        if not isinstance(exc, Exception):
            raise
        raise InstallError(f'Failed to install "{src}" ({exc})') from exc


def uninstall(install_folder):
    """Remove the application installation directory."""
    if not os.path.isdir(install_folder):
        raise NotADirectoryError(install_folder)
    mozfile.remove(install_folder)


def install_cli(argv=None):
    parser = OptionParser(usage="usage: %prog [options] installer")
    parser.add_option(
        "-d",
        "--destination",
        dest="dest",
        default=os.getcwd(),
        help='Directory to install application into. [default: "%default"]',
    )
    parser.add_option(
        "--app",
        dest="app",
        default="firefox",
        help="Application being installed. [default: %default]",
    )
    (options, args) = parser.parse_args(argv)
    if len(args) != 1:
        parser.error("An installer file has to be specified.")

    src = args[0]

    if os.path.isdir(src):
        binary = get_binary(src, app_name=options.app)
    else:
        install_path = install(src, options.dest)
        binary = get_binary(install_path, app_name=options.app)

    print(binary)


def uninstall_cli(argv=None):
    parser = OptionParser(usage="usage: %prog install_path")

    (options, args) = parser.parse_args(argv)
    if len(args) != 1:
        parser.error("An installation path has to be specified.")

    uninstall(args[0])
