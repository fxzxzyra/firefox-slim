/* Any copyright is dedicated to the Public Domain.
   http://creativecommons.org/publicdomain/zero/1.0/ */

add_task(async function test_authentication_log_level_updates() {
  const pref = "prompts.authentication.loglevel";
  const { AuthLogger } = ChromeUtils.importESModule(
    "moz-src:///toolkit/modules/AuthLogger.sys.mjs"
  );
  const messages = new Set();
  const pending = new Map();
  const storage = Cc["@mozilla.org/consoleAPI-storage;1"].getService(
    Ci.nsIConsoleAPIStorage
  );
  const listener = message => {
    for (const argument of message.arguments) {
      messages.add(argument);
      const resolve = pending.get(argument);
      if (resolve) {
        pending.delete(argument);
        resolve();
      }
    }
  };
  storage.addLogEventListener(
    listener,
    Services.scriptSecurityManager.getSystemPrincipal()
  );
  registerCleanupFunction(() => {
    storage.removeLogEventListener(listener);
    Services.prefs.clearUserPref(pref);
  });
  Services.prefs.clearUserPref(pref);

  const first = AuthLogger.createLogger("FirstAuthConsumer");
  const second = AuthLogger.createLogger("SecondAuthConsumer");
  async function flush(marker) {
    const observed = new Promise(resolve => pending.set(marker, resolve));
    second.warn(marker);
    await observed;
  }

  first.debug("auth-level-disabled-first");
  second.debug("auth-level-disabled-second");
  await flush("auth-level-initial-barrier");
  Assert.ok(!messages.has("auth-level-disabled-first"));
  Assert.ok(!messages.has("auth-level-disabled-second"));

  Services.prefs.setStringPref(pref, "Debug");
  first.debug("auth-level-enabled-first");
  second.debug("auth-level-enabled-second");
  await flush("auth-level-enabled-barrier");
  Assert.ok(messages.has("auth-level-enabled-first"));
  Assert.ok(messages.has("auth-level-enabled-second"));

  Services.prefs.clearUserPref(pref);
  first.debug("auth-level-reset-first");
  second.debug("auth-level-reset-second");
  await flush("auth-level-reset-barrier");
  Assert.ok(!messages.has("auth-level-reset-first"));
  Assert.ok(!messages.has("auth-level-reset-second"));
});
