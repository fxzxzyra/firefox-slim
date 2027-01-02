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

async function getCertErrorCode() {
  try {
    return document.getFailedCertSecurityInfo().errorCodeString;
  } catch (e) {
    return undefined;
  }
}

async function retryCertErrorCode() {
  return new Promise(res => {
    setTimeout(() => {
      res(getCertErrorCode());
    }, 100);
  });
}

async function ensureCertErrorCode() {
  if (!gIsCertError) {
    return;
  }
  let errorCode = await getCertErrorCode();
  let i = 0;
  while (!errorCode && i < 3) {
    i++;
    errorCode = await retryCertErrorCode();
  }
}

function maybeShowSSLKeyLoggingWarning() {
  if (!RPMIsSSLKeyLoggingEnabled()) {
    return;
  }
  const warning = document.getElementById("sslKeyLoggingWarning");
  if (warning && RPMGetBoolPref("network.sslkeylog_warning")) {
    warning.hidden = false;
  }
}

async function main() {
  await ensureCertErrorCode();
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
