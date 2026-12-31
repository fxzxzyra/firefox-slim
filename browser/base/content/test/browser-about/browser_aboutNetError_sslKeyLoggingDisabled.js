/* Any copyright is dedicated to the Public Domain.
 * http://creativecommons.org/publicdomain/zero/1.0/ */

"use strict";

// SSLKEYLOGFILE is unset for this manifest. The counterpart test with the
// variable set lives in sslkeylogging/browser.toml, which runs in its own
// browser instance.

// A host that should reliably fail to connect and produce about:neterror.
const UNREACHABLE_URL = "https://example.invalid.test/";

add_task(async function warning_hidden_when_sslkeylogfile_unset() {
  await BrowserTestUtils.withNewTab(
    { gBrowser, url: "about:blank" },
    async browser => {
      const pageLoaded = BrowserTestUtils.waitForErrorPage(browser);
      BrowserTestUtils.startLoadingURIString(browser, UNREACHABLE_URL);
      await pageLoaded;
      await SpecialPowers.spawn(browser, [], () => {
        const doc = content.document;
        ok(
          doc.documentURI.startsWith("about:neterror"),
          "The network error page loaded"
        );
        const warning = doc.getElementById("sslKeyLoggingWarning");
        ok(
          !warning || !ContentTaskUtils.isVisible(warning),
          "No key logging warning without SSLKEYLOGFILE"
        );
      });
    }
  );
});
