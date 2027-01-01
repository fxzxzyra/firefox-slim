"use strict";

const { HttpServer } = ChromeUtils.importESModule(
  "resource://testing-common/httpd.sys.mjs"
);

const CANONICAL_HTML = "<!DOCTYPE html><html><body>hello</body></html>";
let canonicalURL;
let loopbackPort;

function startServer(contentType, body) {
  let server = new HttpServer();
  server.registerPathHandler("/", (request, response) => {
    response.setHeader("Access-Control-Allow-Origin", "*", false);
    response.setHeader("Content-Type", contentType, false);
    response.setStatusLine(request.httpVersion, 200, "OK");
    response.write(body);
  });
  server.start();
  return server;
}

add_setup(async function setup() {
  let privateServer = startServer("text/plain", "hello");
  let loopbackServer = startServer("text/plain", "hello");
  let publicServer = startServer(
    "text/html",
    `<!DOCTYPE html><html><body><script>fetch('http://localhost:${privateServer.identity.primaryPort}/').then(r => r.text()).then(t => document.body.textContent = t);</script></body></html>`
  );
  registerCleanupFunction(async () => {
    await publicServer.stop();
    await privateServer.stop();
    await loopbackServer.stop();
  });

  loopbackPort = loopbackServer.identity.primaryPort;
  let publicPort = publicServer.identity.primaryPort;
  canonicalURL = `http://127.0.0.1:${publicPort}/`;

  await SpecialPowers.pushPrefEnv({
    set: [
      ["network.lna.blocking", true],
      ["captivedetect.canonicalURL", canonicalURL],
      ["captivedetect.canonicalContent", CANONICAL_HTML],
      // Set up address space override to this page appear as public
      ["network.lna.address_space.public.override", `127.0.0.1:${publicPort}`],
      [
        "network.lna.address_space.private.override",
        `127.0.0.1:${privateServer.identity.primaryPort}`,
      ],
    ],
  });
});

async function checkPrivateNetworkAccess(browser) {
  await SpecialPowers.spawn(browser, [], async () => {
    await ContentTaskUtils.waitForCondition(
      () => content.document.body?.textContent === "hello",
      "The page displays the response from the private network"
    );
  });
  ok(
    !PopupNotifications.getNotification("local-network", browser),
    "Private network access during portal login should not prompt"
  );
}

// Tests that a captive portal tab making a request to a local network
// resource does not trigger an LNA permission prompt.
add_task(async function test_captivePortalTab_noLnaPrompt() {
  // Simulate portal detection
  await portalDetected();

  let portalTabPromise = BrowserTestUtils.waitForNewTab(
    gBrowser,
    canonicalURL,
    true
  );

  // Wait for the captive portal notification
  let notification = await ensurePortalNotification(window);

  // Click the notification button to open the captive portal tab
  let button = notification.querySelector("button.notification-button");
  button.click();

  let portalTab = await portalTabPromise;

  // Verify the tab has the isCaptivePortalTab flag set
  ok(
    portalTab.linkedBrowser.browsingContext.isCaptivePortalTab,
    "Captive portal tab should have isCaptivePortalTab flag set"
  );

  await checkPrivateNetworkAccess(portalTab.linkedBrowser);

  await SpecialPowers.spawn(portalTab.linkedBrowser, [loopbackPort], port => {
    content.fetch(`http://localhost:${port}/`);
  });
  await TestUtils.waitForCondition(
    () =>
      PopupNotifications.getNotification(
        "loopback-network",
        portalTab.linkedBrowser
      ),
    "Waiting for localhost prompt"
  );

  // Clean up
  await BrowserTestUtils.removeTab(portalTab);
  await freePortal(true);
});

// Tests that a regular tab (non-captive portal) does NOT trigger an LNA
// permission prompt when accessing local network resources during captive portal.
add_task(async function test_regularTab_noLnaPrompt_duringCaptivePortal() {
  await portalDetected();

  // Wait for the captive portal notification
  await ensurePortalNotification(window);

  const tab = await BrowserTestUtils.openNewForegroundTab(
    gBrowser,
    canonicalURL
  );

  // Verify the tab does not have the isCaptivePortalTab flag set
  ok(
    !tab.linkedBrowser.browsingContext.isCaptivePortalTab,
    "Regular tab should not have isCaptivePortalTab flag set"
  );

  await checkPrivateNetworkAccess(tab.linkedBrowser);

  // Clean up
  await BrowserTestUtils.removeTab(tab);
  await freePortal(true);
});
