/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

import { XPCOMUtils } from "resource://gre/modules/XPCOMUtils.sys.mjs";

const lazy = {};

XPCOMUtils.defineLazyServiceGetters(lazy, {
  ExternalProtocolService: [
    "@mozilla.org/uriloader/external-protocol-service;1",
    Ci.nsIExternalProtocolService,
  ],
});

ChromeUtils.defineESModuleGetters(lazy, {
  SitePermissions: "resource:///modules/SitePermissions.sys.mjs",
});

const REGISTER_PERMISSION = "register-protocol-handler";

export class WebProtocolHandlerRegistrar {
  /**
   * See nsIWebProtocolHandlerRegistrar
   */
  removeProtocolHandler(aProtocol, aURITemplate) {
    let handlerInfo =
      lazy.ExternalProtocolService.getProtocolHandlerInfo(aProtocol);
    let handlers = handlerInfo.possibleApplicationHandlers;
    for (let i = 0; i < handlers.length; i++) {
      try {
        // We only want to test web handlers
        let handler = handlers.queryElementAt(i, Ci.nsIWebHandlerApp);
        if (handler.uriTemplate == aURITemplate) {
          handlers.removeElementAt(i);
          let hs = Cc["@mozilla.org/uriloader/handler-service;1"].getService(
            Ci.nsIHandlerService
          );
          hs.store(handlerInfo);
          return;
        }
      } catch (e) {
        /* it wasn't a web handler */
      }
    }
  }

  /**
   * Whether the user blocked the site from asking to register a protocol
   * handler, either persistently ("Never allow") or temporarily for the
   * browser ("x" button).
   *
   * The permission is keyed on the top-level site, so requests from its
   * iframes, including third-party ones, are treated as requests from the
   * top-level site. This mirrors permissions delegated via Permissions Policy.
   *
   * @param {nsIPrincipal} principal The top-level content principal.
   * @param {MozBrowser} browser
   * @returns {boolean}
   */
  _isRegistrationPromptBlocked(principal, browser) {
    return (
      lazy.SitePermissions.getForPrincipal(
        principal,
        REGISTER_PERMISSION,
        browser
      ).state === lazy.SitePermissions.BLOCK
    );
  }

  /**
   * Blocks the site from asking to register a protocol handler.
   *
   * @param {nsIPrincipal} principal The top-level content principal.
   * @param {number} scope SitePermissions.SCOPE_PERSISTENT or
   *   SitePermissions.SCOPE_TEMPORARY.
   * @param {MozBrowser} browser Required for SCOPE_TEMPORARY.
   */
  _blockRegistrationPrompt(principal, scope, browser) {
    lazy.SitePermissions.setForPrincipal(
      principal,
      REGISTER_PERMISSION,
      lazy.SitePermissions.BLOCK,
      scope,
      browser
    );
  }

  /**
   * Determines if a web handler is already registered.
   *
   * @param {string} aProtocol
   *        The scheme of the web handler we are checking for.
   * @param {string} aURITemplate
   *        The URI template that the handler uses to handle the protocol.
   * @returns {boolean} true if it is already registered, false otherwise.
   */
  _protocolHandlerRegistered(aProtocol, aURITemplate) {
    let handlerInfo =
      lazy.ExternalProtocolService.getProtocolHandlerInfo(aProtocol);
    let handlers = handlerInfo.possibleApplicationHandlers;
    for (let handler of handlers.enumerate()) {
      // We only want to test web handlers
      if (
        handler instanceof Ci.nsIWebHandlerApp &&
        handler.uriTemplate == aURITemplate
      ) {
        return true;
      }
    }
    return false;
  }

  /**
   * See nsIWebProtocolHandlerRegistrar
   */
  registerProtocolHandler(
    aProtocol,
    aURI,
    aTitle,
    aDocumentURI,
    aBrowserOrWindow
  ) {
    // first mitigation: check if the API call comes from another domain
    aProtocol = (aProtocol || "").toLowerCase();
    if (!aURI || !aDocumentURI) {
      return;
    }

    let browser = aBrowserOrWindow; // This is the e10s case.
    if (aBrowserOrWindow instanceof Ci.nsIDOMWindow) {
      // In the non-e10s case, grab the browser off the same-process window.
      let rootDocShell = aBrowserOrWindow.docShell.sameTypeRootTreeItem;
      browser = rootDocShell.QueryInterface(Ci.nsIDocShell).chromeEventHandler;
    }

    let browserWindow = browser.documentGlobal;
    try {
      browserWindow.navigator.checkProtocolHandlerAllowed(
        aProtocol,
        aURI,
        aDocumentURI
      );
    } catch (ex) {
      // We should have already shown the user an error.
      return;
    }

    // If the protocol handler is already registered, just return early.
    if (this._protocolHandlerRegistered(aProtocol, aURI.spec)) {
      return;
    }

    let principal = browser.contentPrincipal;
    if (this._isRegistrationPromptBlocked(principal, browser)) {
      return;
    }

    // Now Ask the user and provide the proper callback
    let notificationIcon = aURI.prePath + "/favicon.ico";
    let notificationValue = "Protocol Registration: " + aProtocol;
    let addButton = {
      "l10n-id": "protocolhandler-add-handler-button",
      protocolInfo: { protocol: aProtocol, uri: aURI.spec, name: aTitle },
      primary: true,

      callback(aNotification, aButtonInfo) {
        let protocol = aButtonInfo.protocolInfo.protocol;
        let name = aButtonInfo.protocolInfo.name;

        let handler = Cc[
          "@mozilla.org/uriloader/web-handler-app;1"
        ].createInstance(Ci.nsIWebHandlerApp);
        handler.name = name;
        handler.uriTemplate = aButtonInfo.protocolInfo.uri;

        let handlerInfo =
          lazy.ExternalProtocolService.getProtocolHandlerInfo(protocol);
        handlerInfo.possibleApplicationHandlers.appendElement(handler);

        // Since the user has agreed to add a new handler, chances are good
        // that the next time they see a handler of this type, they're going
        // to want to use it.  Reset the handlerInfo to ask before the next
        // use.
        handlerInfo.alwaysAskBeforeHandling = true;

        let hs = Cc["@mozilla.org/uriloader/handler-service;1"].getService(
          Ci.nsIHandlerService
        );
        hs.store(handlerInfo);
      },
    };

    let neverAllowButton = {
      "l10n-id": "protocolhandler-never-allow-button",
      callback: () => {
        this._blockRegistrationPrompt(
          principal,
          lazy.SitePermissions.SCOPE_PERSISTENT
        );
      },
    };

    let notificationBox = browser.getTabBrowser().getNotificationBox(browser);

    // check if the notification box is already shown
    if (notificationBox.getNotificationWithValue(notificationValue)) {
      return;
    }

    browserWindow.MozXULElement.insertFTLIfNeeded(
      "browser/webProtocolHandler.ftl"
    );

    notificationBox.appendNotification(
      notificationValue,
      {
        label: {
          "l10n-id": "protocolhandler-add-handler-message",
          "l10n-args": { host: aURI.host, protocol: aProtocol },
        },
        image: notificationIcon,
        priority: notificationBox.PRIORITY_INFO_LOW,
        // "dismissed" only fires for the "x" button, not the action buttons.
        eventCallback: eventType => {
          if (eventType === "dismissed") {
            this._blockRegistrationPrompt(
              principal,
              lazy.SitePermissions.SCOPE_TEMPORARY,
              browser
            );
          }
        },
      },
      [addButton, neverAllowButton]
    );
  }

  /**
   * See nsISupports
   */
  QueryInterface = ChromeUtils.generateQI(["nsIWebProtocolHandlerRegistrar"]);
}
