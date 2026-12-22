/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this file,
 * You can obtain one at http://mozilla.org/MPL/2.0/. */

"use strict";

ChromeUtils.defineESModuleGetters(this, {
  TelemetryController: "resource://gre/modules/TelemetryController.sys.mjs",
  TelemetryUtils: "resource://gre/modules/TelemetryUtils.sys.mjs",
});

this.telemetry = class extends ExtensionAPI {
  getAPI(_context) {
    return {
      telemetry: {
        submitPing(type, payload, options) {
          try {
            TelemetryController.submitExternalPing(type, payload, options);
          } catch (ex) {
            throw new ExtensionUtils.ExtensionError(ex);
          }
        },
        canUpload() {
          try {
            return Services.prefs.getBoolPref(
              TelemetryUtils.Preferences.FhrUploadEnabled,
              false
            );
          } catch (ex) {
            throw new ExtensionUtils.ExtensionError(ex);
          }
        },
        scalarAdd(_name, _value) {
          // No-op since bug 1930196 (Fx134).
        },
        scalarSet(_name, _value) {
          // No-op since bug 1930196 (Fx134).
        },
        scalarSetMaximum(_name, _value) {
          // No-op since bug 1930196 (Fx134).
        },
        keyedScalarAdd(_name, _key, _value) {
          // No-op since bug 1930196 (Fx134).
        },
        keyedScalarSet(_name, _key, _value) {
          // No-op since bug 1930196 (Fx134).
        },
        keyedScalarSetMaximum(_name, _key, _value) {
          // No-op since bug 1930196 (Fx134).
        },
        recordEvent(_category, _method, _object, _value, _extra) {
          // No-op since bug 1894533 (Fx132).
        },
        registerScalars(_category, _data) {
          // No-op since bug 1930196 (Fx134).
        },
        setEventRecordingEnabled(_category, _enabled) {
          // No-op since bug 1920562 (Fx133).
        },
        registerEvents(_category, _data) {
          // No-op since bug 1894533 (Fx132).
        },
      },
    };
  }
};
