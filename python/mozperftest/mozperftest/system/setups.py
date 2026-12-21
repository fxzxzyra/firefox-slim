# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL was not distributed with this
# file, You can obtain one at http://mozilla.org/MPL/2.0/.
import re
import subprocess

import mozversion

from mozperftest.utils import (
    CHROME_DESKTOP_APPS,
    FIREFOX_DESKTOP_APPS,
    ON_TRY,
)


class MultipleApplicationSetups(Exception):
    """Raised when there are multiple setup classes for an application."""

    pass


app_setups = {}


def binary_setup(klass):
    for app in klass.apps:
        if app in app_setups:
            raise MultipleApplicationSetups(f"{app} already has a setup class")
        app_setups[app] = klass
    return klass


def get_app_setup(app):
    app_setup = app_setups.get(app, None)
    return app_setup


class DesktopVersionProducer:
    def __init__(self, application, logger):
        self.application = application
        self.logger = logger

    def get_binary_version(self, binary):
        try:
            return mozversion.get_version(binary=binary).get("application_version")
        except Exception:
            pass

        version = None
        try:
            command = [binary, "--version"]
            proc = subprocess.run(
                command, check=True, timeout=10, capture_output=True, text=True
            )

            bmeta = proc.stdout.split("\n")
            meta_re = re.compile(r"([A-z\s]+)\s+([\w.]*)")
            if len(bmeta) != 0:
                match = meta_re.match(bmeta[0])
                if match:
                    version = match.group(2)
        except Exception as e:
            self.logger.warning(
                f"Failed to get browser meta data through fallback method: {e.__class__.__name__}-{e}"
            )
            raise e

        return version


class BaseSetup:
    def __init__(self, application, layer_obj):
        self.application = application
        self.logger = layer_obj
        self.get_binary_path = layer_obj.mach_cmd.get_binary_path

    def get_binary_version(self, binary):
        return DesktopVersionProducer(self.application, self.logger).get_binary_version(
            binary
        )


@binary_setup
class FirefoxSetup(BaseSetup):
    apps = FIREFOX_DESKTOP_APPS

    def setup_binary(self):
        if ON_TRY:
            self.logger.warning(
                "Cannot setup Firefox binary automatically in CI. Provide the path "
                "with --binary."
            )
            return None
        return self.get_binary_path()


@binary_setup
class ChromeSetup(BaseSetup):
    apps = CHROME_DESKTOP_APPS

    def setup_binary(self):
        if ON_TRY:
            self.logger.warning(
                "Cannot setup Chrome binary automatically in CI. Provide the path "
                "with --binary."
            )
            return None
        return (
            subprocess.check_output(["which", "google-chrome"]).decode("utf-8").strip()
        )
