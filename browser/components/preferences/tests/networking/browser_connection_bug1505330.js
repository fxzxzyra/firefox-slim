/* Any copyright is dedicated to the Public Domain.
 * http://creativecommons.org/publicdomain/zero/1.0/ */

"use strict";

// Locking an individual proxy preference must not disable proxy mode selection.
add_task(async function testProxyPreferenceLock() {
  await SpecialPowers.pushPrefEnv({
    set: [
      ["network.proxy.type", 1],
      ["network.proxy.socks_version", 4],
    ],
  });
  registerCleanupFunction(() => {
    Services.prefs.unlockPref("network.proxy.socks_remote_dns");
  });
  Services.prefs.lockPref("network.proxy.socks_remote_dns");

  await openPreferencesViaOpenPreferencesAPI("general", { leaveOpen: true });
  const connectionURL =
    "chrome://browser/content/preferences/dialogs/connection.xhtml";
  const dialog = await openAndLoadSubDialog(connectionURL);

  ok(
    !dialog.document.getElementById("networkProxyType").firstChild.disabled,
    "Connection options should not be disabled"
  );
  ok(
    dialog.document.getElementById("networkProxySOCKS4RemoteDNS").disabled,
    "The locked SOCKS DNS option should be disabled"
  );

  dialog.close();
  Services.prefs.unlockPref("network.proxy.socks_remote_dns");
  gBrowser.removeCurrentTab();
  await SpecialPowers.popPrefEnv();
});
