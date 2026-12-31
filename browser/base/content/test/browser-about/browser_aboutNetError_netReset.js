/* Any copyright is dedicated to the Public Domain.
 * http://creativecommons.org/publicdomain/zero/1.0/ */

"use strict";

// Closing the connection right after accepting it, before any response is
// sent, surfaces as NS_ERROR_NET_RESET.
function startDropServer() {
  const server = Cc["@mozilla.org/network/server-socket;1"].createInstance(
    Ci.nsIServerSocket
  );
  server.init(-1, true, -1);
  server.asyncListen({
    onSocketAccepted(socket, transport) {
      transport.close(Cr.NS_OK);
    },
    onStopListening() {},
  });
  registerCleanupFunction(() => server.close());
  return server.port;
}

// nsITLSServerSocket needs a certificate with a corresponding private key
// available. In mochitests, the certificate with the common name "Mochitest
// client" has such a key.
async function getTestServerCertificate() {
  const certDB = Cc["@mozilla.org/security/x509certdb;1"].getService(
    Ci.nsIX509CertDB
  );
  for (const cert of await certDB.getCerts()) {
    if (cert.commonName == "Mochitest client") {
      return cert;
    }
  }
  return null;
}

// Completes the TLS handshake, then closes the connection right after, also
// surfacing as NS_ERROR_NET_RESET (see browser_navigation_failures.js).
function startTLSDropServer(cert) {
  const server = Cc["@mozilla.org/network/tls-server-socket;1"].createInstance(
    Ci.nsITLSServerSocket
  );
  server.init(-1, true, -1);
  server.serverCert = cert;

  let input, output;
  const listener = {
    onSocketAccepted(socket, transport) {
      const connectionInfo = transport.securityCallbacks.getInterface(
        Ci.nsITLSServerConnectionInfo
      );
      connectionInfo.setSecurityObserver(listener);
      input = transport.openInputStream(0, 0, 0);
      output = transport.openOutputStream(0, 0, 0);
    },
    onHandshakeDone() {
      input.asyncWait(
        {
          onInputStreamReady() {
            input.close();
            output.close();
          },
        },
        0,
        0,
        Services.tm.currentThread
      );
    },
    onStopListening() {},
  };

  server.setSessionTickets(false);
  server.asyncListen(listener);
  registerCleanupFunction(() => server.close());
  return server;
}

async function checkDroppedConnection(url) {
  const tab = await openErrorPage(url);
  try {
    await checkNetErrorPage(tab.linkedBrowser, "netReset");
  } finally {
    BrowserTestUtils.removeTab(tab);
  }
}

add_task(async function test_netReset_from_dropped_connection_http() {
  const port = startDropServer();
  await checkDroppedConnection(`http://127.0.0.1:${port}/`);
});

add_task(async function test_netReset_from_dropped_connection_https() {
  const certOverrideService = Cc[
    "@mozilla.org/security/certoverride;1"
  ].getService(Ci.nsICertOverrideService);
  const cert = await getTestServerCertificate();
  const server = startTLSDropServer(cert);
  const port = server.port;
  await SpecialPowers.pushPrefEnv({
    // This test fails on some platforms if we leave IPv6 enabled.
    set: [["network.dns.disableIPv6", true]],
  });
  try {
    certOverrideService.rememberValidityOverride(
      "localhost",
      port,
      {},
      cert,
      true
    );
    await checkDroppedConnection(`https://localhost:${port}/`);
  } finally {
    certOverrideService.clearValidityOverride("localhost", port, {});
    await SpecialPowers.popPrefEnv();
  }
});
