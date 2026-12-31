/* Any copyright is dedicated to the Public Domain.
 * http://creativecommons.org/publicdomain/zero/1.0/ */

"use strict";

// Returns a port that nothing is listening on, so connecting to it is refused.
function getClosedPort() {
  const server = Cc["@mozilla.org/network/server-socket;1"].createInstance(
    Ci.nsIServerSocket
  );
  server.init(-1, true, -1);
  const port = server.port;
  server.close();
  return port;
}

add_task(async function test_refusedLoopbackConnection() {
  const port = getClosedPort();
  for (const host of ["127.0.0.1", "localhost"]) {
    // eslint-disable-next-line sdl/no-insecure-url
    const tab = await openErrorPage(`http://${host}:${port}/`);
    try {
      await checkNetErrorPage(tab.linkedBrowser, "connectionFailure");
      await SpecialPowers.spawn(
        tab.linkedBrowser,
        [port],
        async expectedPort => {
          const doc = content.document;
          const failure = doc.wrappedJSObject.getNetErrorInfo();
          Assert.equal(
            failure.responseStatus,
            0,
            "A refused connection has no HTTP response"
          );
          Assert.equal(
            failure.responseStatusText,
            "",
            "No HTTP reason is invented"
          );
          const card = doc.querySelector("net-error-card").wrappedJSObject;
          await ContentTaskUtils.waitForCondition(
            () =>
              card.shadowRoot
                .querySelector(".what-can-you-do-list")
                .textContent.includes(String(expectedPort)),
            "The local server diagnostic identifies the refused port"
          );
        }
      );
    } finally {
      BrowserTestUtils.removeTab(tab);
    }
  }
});
