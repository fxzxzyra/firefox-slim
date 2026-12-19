/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

import { AuthLogger } from "moz-src:///toolkit/modules/AuthLogger.sys.mjs";
import { XPCOMUtils } from "resource://gre/modules/XPCOMUtils.sys.mjs";

const lazy = {};

XPCOMUtils.defineLazyServiceGetter(
  lazy,
  "webauthnService",
  "@mozilla.org/webauthn/service;1",
  Ci.nsIWebAuthnService
);

ChromeUtils.defineLazyGetter(
  lazy,
  "strings",
  () => new Localization(["toolkit/webauthnDialog.ftl"])
);
ChromeUtils.defineLazyGetter(lazy, "log", () =>
  AuthLogger.createLogger("WebAuthnFeature")
);

if (Services.appinfo.processType !== Services.appinfo.PROCESS_TYPE_DEFAULT) {
  throw new Error(
    "WebAuthnFeature.sys.mjs should only run in the parent process"
  );
}

class WebAuthnSupport {
  async autocompleteItemsAsync(browsingContextId, formOrigin) {
    let transactionId = lazy.webauthnService.hasPendingConditionalGet(
      browsingContextId,
      formOrigin
    );
    if (transactionId == 0) {
      // No pending transaction
      return [];
    }
    const result = [];
    let credentials = await new Promise(resolve => {
      let callback = {
        QueryInterface: ChromeUtils.generateQI([
          "nsIWebAuthnAutoFillEntriesCallback",
        ]),
        resolve,
        reject: () => resolve([]),
      };
      lazy.webauthnService.getAutoFillEntries(transactionId, callback);
    });

    let labels = credentials.map(x => ({
      id: "webauthn-specific-passkey-label",
      args: { domain: x.rpId },
    }));
    if (!credentials.length) {
      labels.push({ id: "webauthn-a-passkey-label" });
    } else {
      labels.push({ id: "webauthn-another-passkey-label" });
    }
    const formattedLabels = await lazy.strings.formatValues(labels);
    for (let i = 0; i < credentials.length; i++) {
      result.push({
        image: "chrome://browser/content/logos/passkey.svg",
        label: credentials[i].userName,
        secondary: formattedLabels[i],
        fillMessageName: "FormHistory:PromptForAuthenticator",
        fillMessageData: {
          selection: {
            transactionId,
            credentialId: credentials[i].credentialId,
          },
        },
      });
    }
    // `getAutoFillEntries` may not return all of the credentials on the device
    // (in particular it will not include credentials with a protection policy
    // that forbids silent discovery), so we include a catch-all entry in the
    // list. If the user selects this entry, the WebAuthn transaction will
    // proceed using the modal UI.
    result.push({
      image: "chrome://browser/content/logos/passkey.svg",
      label: formattedLabels[formattedLabels.length - 1],
      secondary: "",
      fillMessageName: "FormHistory:PromptForAuthenticator",
      fillMessageData: {
        selection: {
          transactionId,
        },
      },
    });
    return result;
  }

  promptForAuthenticator(selection) {
    lazy.log.info("Prompting to authenticate with relying party.");
    if (selection.credentialId) {
      lazy.webauthnService.selectAutoFillEntry(
        selection.transactionId,
        selection.credentialId
      );
    } else {
      lazy.webauthnService.resumeConditionalGet(selection.transactionId);
    }
  }
}

export const WebAuthnFeature = new WebAuthnSupport();
