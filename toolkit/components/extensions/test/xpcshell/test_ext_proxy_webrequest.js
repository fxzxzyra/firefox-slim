"use strict";

ChromeUtils.defineESModuleGetters(this, {
  HttpServer: "resource://testing-common/httpd.sys.mjs",
});

// Keep the test harness from installing its own proxy filter.
const proxy = new HttpServer();
proxy.start(-1);
proxy.registerPathHandler("/fubar", (request, response) => {
  response.setStatusLine(request.httpVersion, 200, "OK");
  response.write("ok");
});
registerCleanupFunction(() => {
  return new Promise(resolve => {
    proxy.stop(resolve);
  });
});

add_task(async function test_proxy_webrequest() {
  function background(host, port) {
    let observed = false;
    browser.webRequest.onBeforeRequest.addListener(
      details => {
        browser.test.assertEq(
          host,
          details.proxyInfo?.host,
          "proxy host matched"
        );
        browser.test.assertEq(
          port,
          details.proxyInfo?.port,
          "proxy port matched"
        );
        observed = true;
      },
      { urls: ["http://example.com/*"] }
    );
    browser.webRequest.onCompleted.addListener(
      () => {
        browser.test.assertTrue(observed, "Observed the proxied request");
        browser.test.notifyPass("proxytest");
      },
      { urls: ["http://example.com/*"] }
    );
    browser.webRequest.onErrorOccurred.addListener(
      () => {
        browser.test.notifyFail("proxytest");
      },
      { urls: ["http://example.com/*"] }
    );

    browser.proxy.onRequest.addListener(
      () => ({ type: "http", host, port }),
      { urls: ["http://example.com/*"] }
    );
    browser.test.sendMessage("ready");
  }

  let extension = ExtensionTestUtils.loadExtension({
    manifest: {
      permissions: ["proxy", "webRequest", "http://example.com/*"],
    },
    background: `(${background})("${proxy.identity.primaryHost}", ${proxy.identity.primaryPort})`,
  });

  await extension.startup();
  await extension.awaitMessage("ready");
  let ok = extension.awaitFinish("proxytest");
  let contentPage = await ExtensionTestUtils.loadContentPage(
    "http://example.com/fubar"
  );
  await ok;

  await contentPage.close();
  await extension.unload();
});
