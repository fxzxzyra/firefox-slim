/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

import {
  registerEventSink,
  unregisterEventSink,
  EventSink,
  EventSinkSpecification,
  EventTarget,
  TracingLevel,
} from "moz-src:///toolkit/components/uniffi-bindgen-gecko-js/components/generated/RustTracing.sys.mjs";

const lazy = {};
ChromeUtils.defineESModuleGetters(lazy, {
  AsyncShutdown: "resource://gre/modules/AsyncShutdown.sys.mjs",
});

const PREF_CRATES = "toolkit.rust-components.logging.crates";
const METHODS = {
  [TracingLevel.ERROR]: "error",
  [TracingLevel.WARN]: "warn",
  [TracingLevel.INFO]: "info",
  [TracingLevel.DEBUG]: "debug",
  [TracingLevel.TRACE]: "trace",
};

function parseLevel(name) {
  const key = name.toUpperCase();
  if (key === "WARNING") {
    return TracingLevel.WARN;
  }
  return Object.hasOwn(TracingLevel, key) ? TracingLevel[key] : undefined;
}

// Rust delivers each event once if either the global or crate filter matches.
function readFilters() {
  const pref = Services.prefs.getStringPref(PREF_CRATES, "");
  let minLevel = pref ? null : TracingLevel.ERROR;
  const targets = new Map();
  for (const entry of pref.split(",")) {
    const spec = entry.trim();
    if (!spec) {
      continue;
    }
    const level = parseLevel(spec);
    if (level !== undefined) {
      minLevel = Math.max(minLevel ?? level, level);
    } else {
      const [target, name = "debug"] = spec.split(":");
      targets.set(target, parseLevel(name) ?? TracingLevel.DEBUG);
    }
  }
  return new EventSinkSpecification({
    minLevel,
    targets: Array.from(targets, ([target, level]) =>
      new EventTarget({ target, level })
    ),
  });
}

class LogForwarder extends EventSink {
  #sinkId = null;
  #console;

  init() {
    const shutdown = lazy.AsyncShutdown.profileBeforeChange;
    if (this.#console || shutdown.isClosed) {
      return;
    }
    this.#console = console.createInstance({});
    shutdown.addBlocker("RustLogForwarder: stop forwarding logs", () => {
      Services.prefs.removeObserver(PREF_CRATES, this);
      this.#unregister();
    });
    Services.prefs.addObserver(PREF_CRATES, this);
    this.#updateFilters();
  }

  observe(_subject, _topic, name) {
    if (name === PREF_CRATES) {
      this.#updateFilters();
    }
  }

  #updateFilters() {
    const spec = readFilters();
    this.#unregister();
    if (spec.minLevel !== null || spec.targets.length) {
      this.#sinkId = registerEventSink(spec, this);
    }
  }

  #unregister() {
    if (this.#sinkId !== null) {
      unregisterEventSink(this.#sinkId);
      this.#sinkId = null;
    }
  }

  onEvent(event) {
    this.#console[METHODS[event.level]](`${event.target}: ${event.message}`);
  }
}

export const RustLogForwarder = new LogForwarder();
