/* Any copyright is dedicated to the Public Domain.
 * http://creativecommons.org/publicdomain/zero/1.0/ */

"use strict";

const { NodeHTTPServer } = ChromeUtils.importESModule(
  "resource://testing-common/NodeServer.sys.mjs"
);

// A 4xx response with no body is what nsURILoader turns into
// NS_ERROR_NET_EMPTY_RESPONSE.
//
// registerPathHandler ships the handler to a separate Node process via
// handler.toString(), so it must not close over anything from this scope;
// pick a self-contained handler before registering it.
async function startEmptyResponseServer(setContentLength) {
  const server = new NodeHTTPServer();
  await server.start();
  const handler = setContentLength
    ? (req, resp) => {
        resp.writeHead(404, { "Content-Length": "0" });
        resp.end();
      }
    : (req, resp) => {
        resp.writeHead(404);
        resp.end();
      };
  await server.registerPathHandler("/empty", handler);
  return server;
}

add_task(async function test_retryEmptyResponse() {
  for (const withLength of [true, false]) {
    const server = await startEmptyResponseServer(withLength);
    const url = server.origin() + "/empty";
    let tab;
    try {
      tab = await openErrorPage(url);
      const browser = tab.linkedBrowser;
      await checkNetErrorPage(browser, "httpErrorPage");
      await server.registerPathHandler("/empty", (req, resp) => {
        resp.writeHead(200, { "Content-Type": "text/plain" });
        resp.end("recovered");
      });
      const loaded = BrowserTestUtils.browserLoaded(browser, false, url);
      await waitForSettledNetErrorCard(browser, {
        clickQuery: "tryAgainButton",
      });
      await loaded;
      await SpecialPowers.spawn(browser, [url], expected => {
        Assert.equal(
          content.document.documentURI,
          expected,
          "Retry replaced the error page"
        );
        Assert.equal(
          content.document.body.textContent,
          "recovered",
          "Retry fetched the new response"
        );
      });
    } finally {
      if (tab) {
        BrowserTestUtils.removeTab(tab);
      }
      await server.stop();
    }
  }
});
