"""Functions to download, install, setup, and use the mitmproxy playback tool"""

# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL was not distributed with this
# file, You can obtain one at http://mozilla.org/MPL/2.0/.
import json
from pathlib import Path

from mozproxy.backends.mitm.mitm import Mitmproxy
from mozproxy.utils import LOG

DEFAULT_CERT_PATH = Path.home() / ".mitmproxy" / "mitmproxy-ca-cert.cer"


class MitmproxyDesktop(Mitmproxy):
    _policy_backup = None

    @property
    def firefox_env(self):
        """Environment overrides for the Firefox process after start()."""
        if self.playback_mode == "direct":
            return {"no_proxy": "*"}

        host = f"[{self.host}]" if ":" in self.host else self.host
        proxy = f"http://{host}:{self.port}"
        return {
            "http_proxy": proxy,
            "https_proxy": proxy,
            "ws_proxy": proxy,
            "wss_proxy": proxy,
            "no_proxy": "localhost,127.0.0.1,::1",
        }

    def setup(self):
        if self.config["app"] != "firefox":
            return

        self.wait_for_ca_cert(DEFAULT_CERT_PATH)
        path = Path(self.browser_path).parent / "distribution" / "policies.json"
        original = path.read_bytes() if path.exists() else None
        data = json.loads(original) if original is not None else {}
        policies = data.setdefault("policies", {})
        installs = policies.setdefault("Certificates", {}).setdefault("Install", [])
        if str(DEFAULT_CERT_PATH) in installs:
            return

        installs.append(str(DEFAULT_CERT_PATH))
        updated = json.dumps(data).encode()
        path.parent.mkdir(exist_ok=True)
        path.write_bytes(updated)
        self._policy_backup = path, original, updated

    def stop(self):
        try:
            super().stop()
        finally:
            if self._policy_backup:
                path, original, updated = self._policy_backup
                if not path.exists() or path.read_bytes() != updated:
                    LOG.warning("Preserving Firefox policies changed during playback")
                elif original is None:
                    path.unlink()
                else:
                    path.write_bytes(original)
                self._policy_backup = None
