# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL was not distributed with this
# file, You can obtain one at http://mozilla.org/MPL/2.0/.

import os
from pathlib import Path

mozbase_dir = Path(__file__).resolve().parents[2]
mozharness_dir = os.environ.get("SCRIPTSPATH", mozbase_dir.parent / "mozharness")


def get_playback(config):
    """Create a mitmproxy playback instance for the supplied configuration."""
    from .backends.mitm.desktop import MitmproxyDesktop
    from .utils import LOG

    tool_name = config.get("playback_tool")
    if tool_name is None:
        LOG.critical("playback_tool name not found in config")
        return None
    if tool_name != "mitmproxy":
        LOG.critical("specified playback tool is unsupported: %s" % tool_name)
        return None
    return MitmproxyDesktop(config)
