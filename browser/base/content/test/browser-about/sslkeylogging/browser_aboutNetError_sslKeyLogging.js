/* Any copyright is dedicated to the Public Domain.
 * http://creativecommons.org/publicdomain/zero/1.0/ */

"use strict";

// SSLKEYLOGFILE is set by the harness for this manifest only, see browser.toml.

// A host that should reliably fail to connect and produce about:neterror.
const UNREACHABLE_URL = "https://example.invalid.test/";

add_task(async function warning_shown_when_sslkeylogfile_set() {
  await BrowserTestUtils.withNewTab(
    { gBrowser, url: "about:blank" },
    async browser => {
      const pageLoaded = BrowserTestUtils.waitForErrorPage(browser);
      BrowserTestUtils.startLoadingURIString(browser, UNREACHABLE_URL);
      await pageLoaded;
      const baseURL = Services.urlFormatter.formatURLPref(
        "app.support.baseURL"
      );
      await SpecialPowers.spawn(browser, [baseURL], async supportURL => {
        const doc = content.document;
        ok(
          doc.documentURI.startsWith("about:neterror"),
          "The network error page loaded"
        );
        const warning = doc.getElementById("sslKeyLoggingWarning");
        await ContentTaskUtils.waitForCondition(
          () => warning && ContentTaskUtils.isVisible(warning),
          "Key logging triggers a visible warning"
        );
        await warning.wrappedJSObject.updateComplete;
        const link = warning.shadowRoot.querySelector("a[href]");
        ok(
          link && ContentTaskUtils.isVisible(link),
          "The warning offers a visible help link"
        );
        is(
          link.href,
          supportURL + "sslkeylogfile-warning",
          "Help explains TLS key logging"
        );
      });
    }
  );
});
