# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL was not distributed with this
# file, You can obtain one at http://mozilla.org/MPL/2.0/.

import os

config = {
    "package-name": "firefox",
    "deb-templates": "browser/installer/linux/app/debian",
    "deb-l10n-templates": "browser/installer/linux/langpack/debian",
    "rpm-templates": "browser/installer/linux/app/rpm",
    "locales-file": "browser/locales/l10n-changesets.json",
    "flatpak-templates": "browser/installer/linux/app/flatpak",
    "fetch-dir": os.environ.get("MOZ_FETCHES_DIR"),
    "extensions-dir": "firefox/distribution/extensions",
}
