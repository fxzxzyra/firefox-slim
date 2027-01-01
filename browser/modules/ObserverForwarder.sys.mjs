/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

const lazy = {};
ChromeUtils.defineESModuleGetters(lazy, {
  CanvasPermissionPromptHelper:
    "moz-src:///browser/modules/CanvasPermissionPromptHelper.sys.mjs",
  PluginManager: "resource:///actors/PluginParent.sys.mjs",
  SerialDeviceSharingHelper:
    "moz-src:///browser/modules/SerialDeviceSharingHelper.sys.mjs",
  WebAuthnPromptHelper:
    "moz-src:///toolkit/modules/WebAuthnPromptHelper.sys.mjs",
});

const observers = {
  "canvas-permissions-prompt": () => lazy.CanvasPermissionPromptHelper,
  "canvas-permissions-prompt-hide-doorhanger": () =>
    lazy.CanvasPermissionPromptHelper,
  "gmp-plugin-crash": () => lazy.PluginManager,
  "serial-device-state-changed": () => lazy.SerialDeviceSharingHelper,
  "webauthn-prompt": () => lazy.WebAuthnPromptHelper,
};

/**
 * Utility to avoid eagerly loading modules that are only needed
 * once a given observer topic is fired. Note that in an ideal world,
 * these observers would be added in parts of the same component that
 * are already loaded at startup, but not all components have such code.
 *
 * This module exists to avoid each component having to reinvent that wheel.
 */
export const ObserverForwarder = {
  init() {
    for (const topic of Object.keys(observers)) {
      Services.obs.addObserver(this, topic);
    }
  },

  observe(subject, topic, data) {
    try {
      observers[topic]().observe(subject, topic, data);
    } catch (e) {
      console.error(e);
    }
  },
};
