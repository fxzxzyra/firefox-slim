/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

/*
 * This module enables consumers to register callbacks on every
 * current and future browser window.
 *
 * Usage: EveryWindow.registerCallback(id, init, uninit);
 *        EveryWindow.unregisterCallback(id);
 *
 * id is expected to be a unique value that identifies the
 * consumer, to be used for unregistration. If the id is already
 * in use, registerCallback returns false without doing anything.
 *
 * Each callback will receive the window for which it is presently
 * being called as the first argument.
 *
 * init is called for windows that are ready at registration, and for
 * other windows when their delayed startup finishes.
 *
 * uninit is called for initialized windows when they close or, by default,
 * before unregisterCallback returns.
 * If the window is closing, a second argument is passed with value `true`.
 */

const callbacks = new Map();

function callForWindows(windows, callback) {
  for (let win of windows) {
    try {
      callback(win);
    } catch (error) {
      console.error(error);
    }
  }
}

export const EveryWindow = {
  /**
   * The current list of all browser windows whose delayedStartupPromise has resolved
   */
  get readyWindows() {
    return Array.from(Services.wm.getEnumerator("navigator:browser")).filter(
      win => win.gBrowserInit?.delayedStartupFinished
    );
  },

  /**
   * Registers init and uninit functions to be called on every window.
   *
   * @param {string} id A unique identifier for the consumer, to be
   *   used for unregistration.
   * @param {function} init The function to be called on every currently
   *   existing window and every future window after delayed startup.
   * @param {function} uninit The function to be called on every window
   *   at the time of callback unregistration or after domwindowclosed.
   * @returns {boolean} Returns false if the id was taken, else true.
   */
  registerCallback: function EW_registerCallback(id, init, uninit) {
    if (callbacks.has(id)) {
      return false;
    }

    const windows = new Set();
    function onReady(win) {
      if (
        win.closed ||
        windows.has(win) ||
        callbacks.get(id)?.onReady !== onReady
      ) {
        return;
      }
      windows.add(win);
      init(win);
    }

    function onClose(win, topic) {
      if (windows.delete(win)) {
        uninit(win, topic == "domwindowclosed");
      }
    }

    callbacks.set(id, { windows, onReady, onClose });
    Services.obs.addObserver(onReady, "browser-delayed-startup-finished");
    Services.obs.addObserver(onClose, "domwindowclosed");

    callForWindows(this.readyWindows, onReady);
    return true;
  },

  /**
   * Unregisters a previously registered consumer.
   *
   * @param {string} id The id to unregister.
   * @param {boolean} [callUninit=true] Whether to call the registered uninit
   *   function on every window.
   */
  unregisterCallback: function EW_unregisterCallback(id, callUninit = true) {
    const callback = callbacks.get(id);
    if (!callback) {
      return;
    }

    callbacks.delete(id);
    Services.obs.removeObserver(
      callback.onReady,
      "browser-delayed-startup-finished"
    );
    Services.obs.removeObserver(callback.onClose, "domwindowclosed");
    if (callUninit) {
      callForWindows(callback.windows, callback.onClose);
    }
  },
};
