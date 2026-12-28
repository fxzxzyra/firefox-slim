# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL was not distributed with this file,
# You can obtain one at http://mozilla.org/MPL/2.0/.


class VersionError(Exception):
    """Failed to read application version information."""


class AppNotFoundError(VersionError):
    """Exception for the application not found"""


class LocalAppNotFoundError(AppNotFoundError):
    """Exception for local application not found"""

    def __init__(self, path):
        super().__init__(f"Application not found at: {path}")
