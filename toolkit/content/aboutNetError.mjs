/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this file,
 * You can obtain one at http://mozilla.org/MPL/2.0/. */

import { NetErrorCard } from "chrome://global/content/net-error-card.mjs";
import {
  gIsCertError,
  isCaptive,
  gErrorCode,
} from "chrome://global/content/aboutNetErrorHelpers.mjs";
import { initializeRegistry } from "chrome://global/content/errors/error-registry.mjs";

const SUPPORT_BASE_URL = RPMGetFormatURLPref("app.support.baseURL");

// If the location of the favicon changes, FAVICON_CERTERRORPAGE_URL and/or
// FAVICON_ERRORPAGE_URL in toolkit/components/places/nsIFaviconService.idl
// should also be updated.
document.getElementById("favicon").href =
  gIsCertError || gErrorCode == "nssFailure2"
    ? "chrome://global/skin/icons/warning.svg"
    : "chrome://global/skin/icons/info.svg";

function maybeShowSSLKeyLoggingWarning() {
  if (!RPMIsSSLKeyLoggingEnabled()) {
    return;
  }
  const warning = document.getElementById("sslKeyLoggingWarning");
  if (warning && RPMGetBoolPref("network.sslkeylog_warning")) {
    warning.hidden = false;
  }
}

function main() {
  if (document.location.href.startsWith(SUPPORT_BASE_URL)) {
    RPMSendAsyncMessage("DisplayOfflineSupportPage", {
      supportPageSlug: document.location.pathname.split("/").pop(),
    });
  }

  initializeRegistry();
  if (gIsCertError && isCaptive()) {
    RPMAddMessageListener("AboutNetErrorCaptivePortalFreed", () => {
      document.location.reload();
    });
  }
  customElements.define("net-error-card", NetErrorCard);
  maybeShowSSLKeyLoggingWarning();
}

main();
