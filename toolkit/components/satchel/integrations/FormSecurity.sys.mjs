/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

export function isInsecurePasswordField(input) {
  if (!input.hasBeenTypePassword) {
    return false;
  }

  const window = input.documentGlobal;
  let isSafePage = window.isSecureContext;
  if (
    !isSafePage &&
    Services.prefs.getBoolPref(
      "security.insecure_field_warning.ignore_local_ip_address"
    )
  ) {
    isSafePage =
      input.nodePrincipal.isLocalIpAddress &&
      window.windowGlobalChild.windowContext.topWindowContext.isLocalIP;
  }
  if (!isSafePage) {
    return true;
  }

  if (!input.form) {
    return false;
  }
  const uri = Services.io.newURI(input.form.action || input.baseURI);
  if (!uri.schemeIs("http")) {
    return false;
  }
  const principal = Services.scriptSecurityManager.createContentPrincipal(
    uri,
    {}
  );
  return !(
    principal.isOriginPotentiallyTrustworthy ||
    (input.nodePrincipal.isLocalIpAddress && principal.isLocalIpAddress)
  );
}
