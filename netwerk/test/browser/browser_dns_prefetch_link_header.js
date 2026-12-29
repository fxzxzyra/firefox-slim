/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

// Test steps:
// 1. Load file_link_dns_prefetch.sjs
// 2.`<link rel="dns-prefetch" href="https://example.org">` is in
//    the server-side sjs, so we will make the dns-request.
// 3. We verify that the dns request was made

const gDashboard = Cc["@mozilla.org/network/dashboard;1"].getService(
  Ci.nsIDashboard
);

async function isRecordFound(hostname) {
  return new Promise(resolve => {
    gDashboard.requestDNSInfo(function (data) {
      let found = false;
      for (let i = 0; i < data.entries.length; i++) {
        if (data.entries[i].hostname == hostname) {
          found = true;
          break;
        }
      }
      resolve(found);
    });
  });
}

let https_requestUrl = `https://example.com/browser/netwerk/test/browser/file_link_dns_prefetch.sjs`;
let http_requestUrl = `http://example.com/browser/netwerk/test/browser/file_link_dns_prefetch.sjs`; // eslint-disable-line sdl/no-insecure-url

add_setup(async function () {
  await SpecialPowers.pushPrefEnv({
    set: [
      ["test.wait300msAfterTabSwitch", true],
      ["network.dns.prefetch_via_proxy", true],
      ["dom.security.https_first", false],
    ],
  });
  // The test page uses the harness proxy. Only the DNS hint targets are direct.
  const service = Cc[
    "@mozilla.org/network/protocol-proxy-service;1"
  ].getService(Ci.nsIProtocolProxyService);
  const filter = {
    QueryInterface: ChromeUtils.generateQI(["nsIProtocolProxyFilter"]),
    applyFilter(uri, proxy, callback) {
      const direct = ["example.org", "www.mozilla.org"].includes(uri.asciiHost);
      callback.onProxyFilterResult(direct ? null : proxy);
    },
  };
  service.registerFilter(filter, 0);
  registerCleanupFunction(() => service.unregisterFilter(filter));

  const dns = Services.dns.QueryInterface(Ci.nsPIDNSService);
  const initialPrefetch = dns.prefetchEnabled;
  dns.prefetchEnabled = true;
  registerCleanupFunction(() => {
    dns.prefetchEnabled = initialPrefetch;
  });
});

// A proxied navigation need not populate the local DNS cache. Verify that
// the page loaded before checking which destinations were prefetched.
async function checkTestPage(browser) {
  await SpecialPowers.spawn(browser, [], () => {
    Assert.ok(content.document.querySelector('link[rel="dns-prefetch"]'));
  });
}

// Test dns-prefetch on https
add_task(async function test_https_dns_prefetch() {
  Services.dns.clearCache();

  await BrowserTestUtils.withNewTab(
    {
      gBrowser,
      url: https_requestUrl,
      waitForLoad: true,
    },
    checkTestPage
  );

  Assert.ok(
    await TestUtils.waitForCondition(() => {
      return isRecordFound("example.org");
    }),
    "Record from link rel=dns-prefetch element should be found"
  );
});

// Test dns-prefetch on http
add_task(async function test_http_dns_prefetch() {
  Services.dns.clearCache();

  await BrowserTestUtils.withNewTab(
    {
      gBrowser,
      url: http_requestUrl,
      waitForLoad: true,
    },
    checkTestPage
  );

  Assert.ok(
    await TestUtils.waitForCondition(() => {
      return isRecordFound("example.org");
    }),
    "Record from link rel=dns-prefetch element should be found"
  );
});

// Test dns-prefetch on https with the feature disabled
add_task(async function test_https_dns_prefetch_disabled() {
  Services.dns.clearCache();

  // Disable the feature to verify that it will not prefetch
  Services.prefs.setBoolPref("network.dns.disablePrefetchFromHTTPS", true);

  await BrowserTestUtils.withNewTab(
    {
      gBrowser,
      url: https_requestUrl,
      waitForLoad: true,
    },
    checkTestPage
  );

  Assert.ok(
    !(await isRecordFound("example.org")),
    "Record from link rel=dns-prefetch element should not be found with disablePrefetchFromHTTPS set"
  );

  Services.prefs.clearUserPref("network.dns.disablePrefetchFromHTTPS");
});

// Test dns-prefetch on http with the feature disabled
add_task(async function test_http_dns_prefetch_disabled() {
  Services.dns.clearCache();

  // Disable the feature to verify, but this test is http, and so prefetch will execute
  Services.prefs.setBoolPref("network.dns.disablePrefetchFromHTTPS", true);

  await BrowserTestUtils.withNewTab(
    {
      gBrowser,
      url: http_requestUrl,
      waitForLoad: true,
    },
    checkTestPage
  );

  Assert.ok(
    await TestUtils.waitForCondition(() => {
      return isRecordFound("example.org");
    }),
    "Record from link rel=dns-prefetch element should be found on http page with disablePrefetchFromHTTPS set"
  );

  Services.prefs.clearUserPref("network.dns.disablePrefetchFromHTTPS");
});

// Test if we speculatively prefetch dns for anchor elements on https documents
add_task(async function test_https_anchor_speculative_dns_prefetch() {
  Services.dns.clearCache();

  await BrowserTestUtils.withNewTab(
    {
      gBrowser,
      url: https_requestUrl,
      waitForLoad: true,
    },
    async function (browser) {
      await checkTestPage(browser);
      Assert.ok(
        !(await isRecordFound("www.mozilla.org")),
        "By default we do not speculatively prefetch dns for anchor elements on https documents"
      );
    }
  );

  // And enable the pref to verify that it works
  Services.prefs.setBoolPref(
    "dom.prefetch_dns_for_anchor_https_document",
    true
  );
  Services.dns.clearCache();

  await BrowserTestUtils.withNewTab(
    {
      gBrowser,
      url: https_requestUrl,
      waitForLoad: true,
    },
    async function (browser) {
      await checkTestPage(browser);
      // The anchor element prefetchs are sent after pageload event; wait for them
      Assert.ok(
        await TestUtils.waitForCondition(() => {
          return isRecordFound("www.mozilla.org");
        }),
        "Speculatively prefetch dns for anchor elements on https documents"
      );
    }
  );

  Services.prefs.clearUserPref("dom.prefetch_dns_for_anchor_https_document");
});

// Test that we speculatively prefetch dns for anchor elements on http documents
add_task(async function test_http_anchor_speculative_dns_prefetch() {
  Services.dns.clearCache();

  await BrowserTestUtils.withNewTab(
    {
      gBrowser,
      url: http_requestUrl,
      waitForLoad: true,
    },
    async function (browser) {
      await checkTestPage(browser);
      Assert.ok(
        await TestUtils.waitForCondition(() => {
          return isRecordFound("example.org");
        }),
        "Record from link rel=dns-prefetch element should be found"
      );

      // The anchor element prefetchs are sent after pageload event; wait for them
      Assert.ok(
        await TestUtils.waitForCondition(() => {
          return isRecordFound("www.mozilla.org");
        }),
        "By default we speculatively prefetch dns for anchor elements on http documents"
      );
    }
  );

  // And disable the pref to verify that we no longer make the requests
  Services.prefs.setBoolPref(
    "dom.prefetch_dns_for_anchor_http_document",
    false
  );
  Services.dns.clearCache();

  await BrowserTestUtils.withNewTab(
    {
      gBrowser,
      url: http_requestUrl,
      waitForLoad: true,
    },
    async function (browser) {
      await checkTestPage(browser);
      Assert.ok(
        await TestUtils.waitForCondition(() => {
          return isRecordFound("example.org");
        }),
        "Record from link rel=dns-prefetch element should be found"
      );
      Assert.ok(
        !(await isRecordFound("www.mozilla.org")),
        "We disabled speculative prefetch dns for anchor elements on http documents"
      );
    }
  );

  Services.prefs.clearUserPref("dom.prefetch_dns_for_anchor_http_document");
});

add_task(async function test_proxy_prevents_local_prefetch() {
  await SpecialPowers.pushPrefEnv({
    set: [["network.dns.notifyResolution", true]],
  });
  const service = Cc[
    "@mozilla.org/network/protocol-proxy-service;1"
  ].getService(Ci.nsIProtocolProxyService);
  const routed = Promise.withResolvers();
  const filter = {
    QueryInterface: ChromeUtils.generateQI(["nsIProtocolProxyFilter"]),
    applyFilter(uri, proxy, callback) {
      if (uri.asciiHost == "example.net") {
        proxy = service.newProxyInfo(
          "http",
          "proxy.example.com",
          8080,
          "",
          "",
          0,
          0xffffffff,
          null
        );
        routed.resolve(uri.spec);
      } else if (uri.asciiHost == "direct.example.org") {
        proxy = null;
      }
      callback.onProxyFilterResult(proxy);
    },
  };
  const lookups = new Set();
  const observe = (_, topic, host) => lookups.add(host);
  Services.obs.addObserver(observe, "dns-resolution-request");
  service.registerFilter(filter, 0);
  try {
    await BrowserTestUtils.withNewTab(http_requestUrl, async browser => {
      const prefetch = href =>
        SpecialPowers.spawn(browser, [href], url => {
          const link = content.document.createElement("link");
          link.rel = "dns-prefetch";
          link.href = url;
          content.document.head.appendChild(link);
        });
      await prefetch("https://example.net:8443/path?private");
      Assert.equal(await routed.promise, "https://example.net:8443/");
      // Wait for a subsequent direct lookup before checking the proxied one.
      await prefetch("https://direct.example.org/");
      await TestUtils.waitForCondition(() => lookups.has("direct.example.org"));
      Assert.ok(
        !lookups.has("example.net"),
        "No local DNS for a proxied origin"
      );
    });
  } finally {
    service.unregisterFilter(filter);
    Services.obs.removeObserver(observe, "dns-resolution-request");
    await SpecialPowers.popPrefEnv();
  }
});
