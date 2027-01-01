/* Test site identity and permission hosts across navigations. */

const { UrlbarTestUtils } = lazy;

requestLongerTimeout(2);

// Greek IDN for 'example.test'.
var idnDomain =
  "\u03C0\u03B1\u03C1\u03AC\u03B4\u03B5\u03B9\u03B3\u03BC\u03B1.\u03B4\u03BF\u03BA\u03B9\u03BC\u03AE";
var tests = [
  {
    name: "normal domain",
    // eslint-disable-next-line sdl/no-insecure-url
    location: "http://test1.example.org/",
    hostForDisplay: "test1.example.org",
    site: "example.org",
  },
  {
    name: "view-source",
    location: "view-source:http://example.com/",
    hostForDisplay: "example.com",
  },
  {
    name: "normal HTTPS",
    location: "https://example.com/",
    hostForDisplay: "example.com",
  },
  {
    name: "IDN subdomain",
    // eslint-disable-next-line sdl/no-insecure-url
    location: "http://sub1.xn--hxajbheg2az3al.xn--jxalpdlp/",
    hostForDisplay: "sub1." + idnDomain,
    site: idnDomain,
  },
  {
    name: "subdomain with port",
    // eslint-disable-next-line sdl/no-insecure-url
    location: "http://sub1.test1.example.org:8000/",
    hostForDisplay: "sub1.test1.example.org",
    site: "example.org:8000",
  },
  {
    name: "subdomain HTTPS",
    location: "https://test1.example.com/",
    hostForDisplay: "test1.example.com",
    site: "example.com",
  },
  {
    name: "view-source HTTPS",
    location: "view-source:https://example.com/",
    hostForDisplay: "example.com",
  },
  {
    name: "IP address",
    location: "http://127.0.0.1:8888/",
    hostForDisplay: "127.0.0.1",
    site: "127.0.0.1:8888",
  },
  {
    name: "about:certificate",
    location:
      "about:certificate?cert=MIIHQjCCBiqgAwIBAgIQCgYwQn9bvO&cert=1pVzllk7ZFHzANBgkqhkiG9w0BAQ",
    hostForDisplay: "about:certificate",
  },
  {
    name: "about:reader",
    location: "about:reader?url=http://example.com",
    hostForDisplay: "example.com",
  },
  {
    name: "chrome:",
    location: "chrome://global/content/mozilla.html",
    hostForDisplay: "chrome://global/content/mozilla.html",
    site: null,
  },
  {
    name: "about:blank?foo with nested moz-safe-about:",
    location: "about:blank?foo",
    hostForDisplay: "about:blank",
    nestedInnerURI: "moz-safe-about:blank?foo",
  },
];

add_task(async function test_site_identity_navigation() {
  for (const sequence of [tests, [...tests].reverse()]) {
    await BrowserTestUtils.withNewTab("about:blank", async browser => {
      for (const test of sequence) {
        await checkSiteIdentity(browser, test);
      }
      await UrlbarTestUtils.closeTrustPanel(window);
    });
  }
});

async function checkSiteIdentity(browser, test) {
  info(test.name);
  const popup = document.getElementById("trustpanel-popup");
  const hidden =
    popup?.state == "open"
      ? BrowserTestUtils.waitForPopupEvent(popup, "hidden")
      : null;
  const loaded = BrowserTestUtils.browserLoaded(browser, false, test.location);
  BrowserTestUtils.startLoadingURIString(browser, test.location);
  await Promise.all([loaded, hidden]);
  if (popup) {
    is(popup.state, "closed", "Navigation closes the previous security view");
  }

  is(
    gIdentityHandler.getHostForDisplay(),
    test.hostForDisplay,
    "The permissions panel identifies the full host"
  );
  if (test.nestedInnerURI) {
    const nestedURI = browser.currentURI.QueryInterface(Ci.nsINestedURI);
    is(
      nestedURI.innerURI.spec,
      test.nestedInnerURI,
      "The nested about URI is preserved"
    );
  }

  await UrlbarTestUtils.openTrustPanel(window);
  const host = document.getElementById("trustpanel-popup-host");
  ok(BrowserTestUtils.isVisible(host), "The site is visible");
  if (test.site === null) {
    ok(
      host.value.includes("chrome"),
      "A chrome resource is identified by its scheme"
    );
  } else {
    is(
      host.value,
      test.site ?? test.hostForDisplay,
      "The panel identifies the site and non-default port"
    );
  }
  await UrlbarTestUtils.openTrustPanelSubview(
    window,
    "trustpanel-securityInformationView"
  );
}
