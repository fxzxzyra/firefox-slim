/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this file,
 * You can obtain one at http://mozilla.org/MPL/2.0/. */

import { ExtensionCommon } from "resource://gre/modules/ExtensionCommon.sys.mjs";
import { ExtensionUtils } from "resource://gre/modules/ExtensionUtils.sys.mjs";
import { XPCOMUtils } from "resource://gre/modules/XPCOMUtils.sys.mjs";

const lazy = XPCOMUtils.declareLazy({
  ExtensionParent: "resource://gre/modules/ExtensionParent.sys.mjs",
  PrivateBrowsingUtils: "resource://gre/modules/PrivateBrowsingUtils.sys.mjs",
  delayBeforeEnablingButtons: { pref: "security.notification_enable_delay" },
});
const { DefaultWeakMap, promiseEvent } = ExtensionUtils;
const { makeWidgetId } = ExtensionCommon;

function preventCloseClickThrough(window) {
  function handleClick(event) {
    if (
      event.target.closest(
        "panel:not(#unified-extensions-panel),#notifications-toolbar"
      )
    ) {
      event.preventDefault();
      event.stopImmediatePropagation();
      Services.console.logStringMessage(
        "Ignored click shortly after extension popup was closed"
      );
    }
  }
  window.addEventListener("click", handleClick, true);
  window.setTimeout(() => {
    window.removeEventListener("click", handleClick, true);
  }, lazy.delayBeforeEnablingButtons);
}

export class SidebarPopup {
  static instances = new DefaultWeakMap(() => new WeakMap());

  static for(extension, window) {
    return this.instances.get(window).get(extension);
  }

  constructor(extension, window, popupURL, browserStyle, action) {
    if (
      lazy.PrivateBrowsingUtils.isWindowPrivate(window) &&
      !extension.privateBrowsingAllowed
    ) {
      throw new Error("The extension cannot open a popup in a private window");
    }
    SidebarPopup.for(extension, window)?.destroy();
    this.extension = extension;
    this.window = window;
    this.popupURL = popupURL;
    this.action = action;
    this.tab = window.gBrowser.selectedTab;
    this.browserStyle = browserStyle;
    this.id = `extension-popup-${makeWidgetId(extension.id)}`;
    this.destroyed = false;
    this.shown = false;
    this.browser = null;
    this.browserReady = Promise.resolve();
    this.viewNode = window.document.createXULElement("vbox");
    this.viewNode.id = this.id;
    this.viewNode.setAttribute("class", "webextension-popup-view");
    this.viewNode.setAttribute("role", "group");
    this.viewNode.setAttribute("flex", "1");
    this.browserLoaded = new Promise((resolve, reject) => {
      this.browserLoadedDeferred = { resolve, reject };
    });
    this.browserLoaded.catch(() => {});
    this.closed = new Promise(resolve => {
      this._resolveClosed = resolve;
    });
    extension.callOnClose(this);
    window.addEventListener("unload", this);
    window.addEventListener("keydown", this, true);
    SidebarPopup.instances.get(window).set(extension, this);
  }

  async open(triggerNode) {
    try {
      if (
        !(await this.window.SidebarController.openExtensionPopup(
          this,
          triggerNode
        )) ||
        this.destroyed
      ) {
        return false;
      }
      this.browserReady = this.createBrowser(this.viewNode, this.popupURL);
      await Promise.race([
        Promise.all([this.browserReady, this.browserLoaded]),
        this.closed,
      ]);
      if (this.destroyed) {
        return false;
      }
      this.shown = true;
      this.window.SidebarController._recordBrowserSize();
      await this.focus();
      if (this.destroyed) {
        return false;
      }
      this.browser.dispatchEvent(
        new this.window.CustomEvent("WebExtPopupLoaded", {
          bubbles: true,
          detail: { extension: this.extension },
        })
      );
      return true;
    } catch (error) {
      if (this.destroyed) {
        return false;
      }
      this.destroy();
      throw error;
    }
  }

  async focus() {
    await this.window.promiseDocumentFlushed(() => {});
    if (!this.destroyed && this.browser) {
      this.browser.focus();
      this.browser.messageManager.sendAsyncMessage("Extension:GrabFocus", {});
    }
  }

  close() {
    this.destroy();
  }

  destroy() {
    if (this.destroyed) {
      return;
    }
    if (
      this.viewNode.isConnected &&
      !this.window.closed &&
      !this.window.SidebarController.uninitializing
    ) {
      preventCloseClickThrough(this.window);
    }
    this.destroyed = true;
    this.shown = false;
    this._resolveClosed();
    this.browserLoadedDeferred.reject(new Error("Popup destroyed"));
    this.extension.forgetOnClose(this);
    this.window.removeEventListener("unload", this);
    this.window.removeEventListener("keydown", this, true);
    if (this.window.SidebarController.extensionPopup === this) {
      this.window.SidebarController.hide({ dismissPanel: false });
    }
    if (this.browser) {
      const mm = this.browser.messageManager;
      mm?.removeMessageListener("Extension:BrowserBackgroundChanged", this);
      mm?.removeMessageListener("Extension:BrowserContentLoaded", this);
      mm?.removeMessageListener("Extension:BrowserResized", this);
      this.browser.removeEventListener("pagetitlechanged", this);
      this.browser.removeEventListener("DOMWindowClose", this);
      this.browser.removeEventListener("DoZoomEnlarge", this, true);
      this.browser.removeEventListener("DoZoomReduce", this, true);
      this.browser.removeEventListener(
        "DidChangeBrowserRemoteness",
        this._initBrowser
      );
    }
    this.viewNode.remove();
    if (SidebarPopup.for(this.extension, this.window) === this) {
      SidebarPopup.instances.get(this.window).delete(this.extension);
    }
    this.browser = null;
  }

  get STYLESHEETS() {
    return this.browserStyle ? ["chrome://browser/content/extension.css"] : [];
  }

  receiveMessage({ name, data }) {
    if (this.destroyed) {
      return;
    }
    switch (name) {
      case "Extension:BrowserBackgroundChanged":
        this.viewNode.style.backgroundColor = data.background || "#fff";
        break;
      case "Extension:BrowserContentLoaded":
        this.browserLoadedDeferred.resolve();
        break;
      case "Extension:BrowserResized":
        this.browser.dispatchEvent(
          new this.window.CustomEvent("WebExtPopupResized", { detail: data })
        );
        break;
    }
  }

  handleEvent(event) {
    switch (event.type) {
      case "unload":
        this.destroy();
        break;
      case "keydown":
        if (
          event.key === "Escape" &&
          event.composedPath().includes(this.viewNode)
        ) {
          event.preventDefault();
          event.stopPropagation();
          this.destroy();
        }
        break;
      case "DOMWindowClose":
        event.preventDefault();
        event.stopPropagation();
        this.destroy();
        break;
      case "pagetitlechanged":
        this.viewNode.setAttribute("aria-label", this.browser.contentTitle);
        break;
      case "DoZoomEnlarge":
      case "DoZoomReduce": {
        const step = event.type === "DoZoomEnlarge" ? 0.1 : -0.1;
        const { ZoomManager } = this.window;
        this.browser.fullZoom = Math.max(
          ZoomManager.MIN,
          Math.min(ZoomManager.MAX, this.browser.fullZoom + step)
        );
        break;
      }
    }
  }

  createBrowser(viewNode, popupURL) {
    let document = viewNode.ownerDocument;

    let stack = document.createXULElement("stack");
    stack.setAttribute("class", "webextension-popup-stack");

    let browser = document.createXULElement("browser");
    browser.setAttribute("type", "content");
    browser.setAttribute("disableglobalhistory", "true");
    browser.setAttribute("messagemanagergroup", "webext-browsers");
    browser.setAttribute("class", "webextension-popup-browser");
    browser.setAttribute("webextension-view-type", "popup");
    browser.setAttribute("tooltip", "aHTMLTooltip");
    browser.setAttribute("contextmenu", "contentAreaContextMenu");
    browser.setAttribute("autocompletepopup", "PopupAutoComplete");
    browser.setAttribute("constrainpopups", "false");

    // Ensure the browser will initially load in the same group as other
    // browsers from the same extension.
    browser.setAttribute(
      "initialBrowsingContextGroupId",
      this.extension.policy.browsingContextGroupId
    );

    if (this.extension.remote) {
      browser.setAttribute("remote", "true");
      browser.setAttribute("remoteType", this.extension.remoteType);
      browser.setAttribute("maychangeremoteness", "true");
    }

    browser.setAttribute("flex", "1");
    stack.setAttribute("flex", "1");

    this.browser = browser;
    this.stack = stack;

    let readyPromise;
    if (this.extension.remote) {
      readyPromise = promiseEvent(browser, "XULFrameLoaderCreated");
    } else {
      readyPromise = promiseEvent(browser, "load");
    }

    stack.appendChild(browser);
    viewNode.appendChild(stack);

    if (!this.extension.remote) {
      // FIXME: bug 1494029 - this code used to rely on the browser binding
      // accessing browser.contentWindow. This is a stopgap to continue doing
      // that, but we should get rid of it in the long term.
      browser.contentWindow; // eslint-disable-line no-unused-expressions
    }

    let setupBrowser = () => {
      let mm = browser.messageManager;
      mm.addMessageListener("Extension:BrowserBackgroundChanged", this);
      mm.addMessageListener("Extension:BrowserContentLoaded", this);
      mm.addMessageListener("Extension:BrowserResized", this);
      browser.addEventListener("pagetitlechanged", this);
      browser.addEventListener("DOMWindowClose", this);
      browser.addEventListener("DoZoomEnlarge", this, true);
      browser.addEventListener("DoZoomReduce", this, true);

      lazy.ExtensionParent.apiManager.emit(
        "extension-browser-inserted",
        browser
      );
      return browser;
    };

    const initBrowser = () => {
      if (this.destroyed) {
        return;
      }
      setupBrowser();
      let mm = browser.messageManager;

      mm.loadFrameScript(
        "chrome://extensions/content/ext-browser-content.js",
        false,
        true
      );

      mm.sendAsyncMessage("Extension:InitBrowser", {
        allowScriptsToClose: true,
        fixedWidth: true,
        maxWidth: 800,
        maxHeight: 600,
        stylesheets: this.STYLESHEETS,
      });
    };

    this._initBrowser = initBrowser;
    browser.addEventListener("DidChangeBrowserRemoteness", initBrowser);

    return readyPromise.then(() => {
      if (this.destroyed) {
        return;
      }
      initBrowser();
      browser.fixupAndLoadURIString(popupURL, {
        triggeringPrincipal: this.extension.principal,
      });
    });
  }
}

// Checks whether there is anything preventing a panel from being opened via
// action.openPopup(), browserAction.openPopup() or pageAction.openPopup().
export function isGloballyBlockingOpenPopup(window) {
  if (window.SidebarController.extensionPopup) {
    return true;
  }
  // previewPanel is null until the tab hover preview implementation has been
  // lazily loaded, which only happens once a preview is about to be shown.
  let previewPanel = window.gBrowser.tabContainer.previewPanel;

  // Avoid covering existing menus and panels. We only need to check before
  // opening the extension popup, because any menus/panels that are opened
  // later will render on top of the extension popup.
  for (let elem of window.document.querySelectorAll("menupopup,panel")) {
    if (elem.state !== "closed" && elem.state !== "hiding") {
      // Tab hover previews are tooltip-like panels tied to the pointer being
      // over the tab strip, so they are not UI that the extension popup could
      // be confused with or used to clickjack.
      if (previewPanel?.isHoverPanel(elem)) {
        continue;
      }
      // State "open" or "showing" means that something else is already shown.
      return true;
    }
  }

  return false;
}
