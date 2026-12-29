"use strict";

AddonTestUtils.init(this);
AddonTestUtils.overrideCertDB();
AddonTestUtils.createAppInfo(
  "xpcshell@tests.mozilla.org",
  "XPCShell",
  "1",
  "43"
);

// The extension routes requests to the local test server.
Services.prefs.setBoolPref("network.proxy.allow_hijacking_localhost", true);

const { ServiceRequest } = ChromeUtils.importESModule(
  "resource://gre/modules/ServiceRequest.sys.mjs"
);

// Prevent the request from reaching out to the network.
const { HttpServer } = ChromeUtils.importESModule(
  "resource://testing-common/httpd.sys.mjs"
);

// No hosts defined to avoid the default proxy filter setup.
const nonProxiedServer = createHttpServer();
nonProxiedServer.registerPathHandler("/", (request, response) => {
  response.setStatusLine(request.httpVersion, 200, "OK");
  response.write("ok!");
});
const { primaryHost, primaryPort } = nonProxiedServer.identity;

async function sendRequest(request) {
  const done = new Promise(resolve => {
    request.onloadend = resolve;
  });
  request.send();
  await done;
}

// Get a free port with no listener to use in the proxyinfo.
function getBadProxyPort() {
  let server = new HttpServer();
  server.start(-1);
  const badPort = server.identity.primaryPort;
  server.stop();
  return badPort;
}

add_task(async function setup() {
  await AddonTestUtils.promiseStartupManager();
});

async function getProxyExtension(proxyDetails) {
  async function background(proxyDetails) {
    browser.proxy.onRequest.addListener(
      () => {
        return proxyDetails;
      },
      { urls: ["<all_urls>"] }
    );

    browser.test.sendMessage("proxied");
  }
  let extensionData = {
    manifest: {
      permissions: ["proxy", "<all_urls>"],
    },
    background: `(${background})(${JSON.stringify(proxyDetails)})`,
    incognitoOverride: "spanning",
    useAddonManager: "temporary",
  };

  let extension = ExtensionTestUtils.loadExtension(extensionData);
  await extension.startup();
  await extension.awaitMessage("proxied");
  return extension;
}

add_task(async function test_failover_content_direct() {
  // load a content page for fetch and non-system principal, expect
  // failover to direct will work.
  const proxyDetails = [
    { type: "http", host: "127.0.0.1", port: getBadProxyPort() },
    { type: "direct" },
  ];

  // We need to load the content page before loading the proxy extension
  // to ensure that we have a valid content page to run fetch from.
  let contentUrl = `http://${primaryHost}:${primaryPort}/`;
  let page = await ExtensionTestUtils.loadContentPage(contentUrl);

  let extension = await getProxyExtension(proxyDetails);

  await ExtensionTestUtils.fetch(contentUrl, `${contentUrl}?t=${Math.random()}`)
    .then(text => {
      equal(text, "ok!", "fetch completed");
    })
    .catch(() => {
      ok(false, "fetch failed");
    });

  await extension.unload();
  await page.close();
});

add_task(async function test_failover_content() {
  const url = `http://${primaryHost}:${primaryPort}/`;
  const page = await ExtensionTestUtils.loadContentPage(url);
  const extension = await getProxyExtension([
    { type: "http", host: "127.0.0.1", port: getBadProxyPort() },
  ]);
  try {
    await Assert.rejects(
      ExtensionTestUtils.fetch(url, `${url}?t=${Math.random()}`),
      /NetworkError/
    );
  } finally {
    await extension.unload();
    await page.close();
  }
});

add_task(async function test_service_request_no_direct_failover() {
  const extension = await getProxyExtension([
    { type: "http", host: "127.0.0.1", port: getBadProxyPort() },
  ]);
  try {
    const request = new ServiceRequest();
    request.open(
      "GET",
      `http://${primaryHost}:${primaryPort}/?t=${Math.random()}`
    );
    await sendRequest(request);
    equal(request.status, 0, "Proxy failure did not trigger a direct request");
    equal(
      request.channel.QueryInterface(Ci.nsIProxiedChannel).proxyInfo.sourceId,
      extension.id,
      "Extension selected the proxy"
    );
  } finally {
    await extension.unload();
  }
});

add_task(async function test_bypass_proxy() {
  const proxyDetails = [
    { type: "http", host: "127.0.0.1", port: getBadProxyPort() },
  ];

  let extension = await getProxyExtension(proxyDetails);

  try {
    const request = new XMLHttpRequest();
    request.open(
      "GET",
      `http://${primaryHost}:${primaryPort}/?t=${Math.random()}`
    );
    request.channel.QueryInterface(Ci.nsIHttpChannelInternal).bypassProxy =
      true;
    await sendRequest(request);
    equal(request.status, 200, "The channel explicitly bypassed the proxy");
    ok(
      !request.channel.QueryInterface(Ci.nsIProxiedChannel).proxyInfo,
      "No proxy used"
    );
  } finally {
    await extension.unload();
  }
});
