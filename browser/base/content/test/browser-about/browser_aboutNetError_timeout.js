/* Any copyright is dedicated to the Public Domain.
 * http://creativecommons.org/publicdomain/zero/1.0/ */

"use strict";

/**
 * Creates a TCP server which binds to a random available port. When Firefox
 * connects to the server, the OS completes the handshake and onSocketAccepted
 * fires. The callback immediately returns without reading or writing anything,
 * and the server just holds the connection open and says nothing, which forces
 * NS_ERROR_NET_TIMEOUT.
 */
function startHangingServer() {
  const server = Cc["@mozilla.org/network/server-socket;1"].createInstance(
    Ci.nsIServerSocket
  );
  server.init(-1, true, -1);
  const openTransports = [];
  server.asyncListen({
    onSocketAccepted(socket, transport) {
      openTransports.push(transport);
    },
    onStopListening() {},
  });
  registerCleanupFunction(() => {
    for (let transport of openTransports) {
      transport.close(Cr.NS_OK);
    }
    server.close();
  });
  return server.port;
}

add_task(async function test_netTimeout() {
  const port = startHangingServer();
  await SpecialPowers.pushPrefEnv({
    set: [
      ["network.http.response.timeout", 1],
      ["network.http.tcp_keepalive.short_lived_connections", false],
      ["network.http.tcp_keepalive.long_lived_connections", false],
    ],
  });
  let tab;
  try {
    tab = await openErrorPage(`http://127.0.0.1:${port}/`);
    await checkNetErrorPage(tab.linkedBrowser, "netTimeout");
    await SpecialPowers.spawn(tab.linkedBrowser, [port], async serverPort => {
      const card =
        content.document.querySelector("net-error-card").wrappedJSObject;
      await ContentTaskUtils.waitForCondition(
        () => card.errorIntro.textContent.includes(`127.0.0.1:${serverPort}`),
        "The timeout identifies the host and port"
      );
    });
  } finally {
    if (tab) {
      BrowserTestUtils.removeTab(tab);
    }
    await SpecialPowers.popPrefEnv();
  }
});
