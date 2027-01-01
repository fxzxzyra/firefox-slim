/**
 * Tests that the right elements of a tab are focused when it is
 * torn out into its own window.
 */

add_task(async function test_detachedTabFocus() {
  for (const { uri, focusUrlbar, visibleHost } of [
    { uri: "about:blank", focusUrlbar: true },
    { uri: "about:home", focusUrlbar: true },
    { uri: "about:newtab", focusUrlbar: true },
    { uri: "about:sessionrestore", focusUrlbar: false },
    { uri: "about:privatebrowsing", focusUrlbar: false },
    {
      uri: "https://example.com/",
      focusUrlbar: false,
      visibleHost: "example.com",
    },
  ]) {
    let tab = BrowserTestUtils.addTab(gBrowser);
    let loaded = BrowserTestUtils.browserLoaded(tab.linkedBrowser, {
      wantLoad: uri,
    });
    BrowserTestUtils.startLoadingURIString(tab.linkedBrowser, uri);
    await loaded;
    let isRemote = tab.linkedBrowser.isRemoteBrowser;

    let win = gBrowser.replaceTabWithWindow(tab);

    try {
      await TestUtils.topicObserved(
        "browser-delayed-startup-finished",
        subject => subject == win
      );
      // Startup defers focusing remote content until its first paint.
      if (isRemote) {
        await win.gBrowserInit.firstContentWindowPaintPromise;
      }

      Assert.equal(
        win.gBrowser.currentURI.spec,
        uri,
        uri + ": uri loaded in detached tab"
      );

      const expectedActiveElement = focusUrlbar
        ? win.gURLBar.inputField
        : win.gBrowser.selectedBrowser;
      Assert.equal(
        win.document.activeElement,
        expectedActiveElement,
        `${uri}: the active element is expected: ${win.document.activeElement?.nodeName}`
      );
      if (visibleHost) {
        Assert.ok(
          win.gURLBar.value.includes(visibleHost),
          "The site address stays visible"
        );
      } else {
        Assert.equal(win.gURLBar.value, "", uri + ": urlbar is empty");
        Assert.ok(
          win.gURLBar.placeholder,
          uri + ": placeholder text is present"
        );
      }
    } finally {
      await BrowserTestUtils.closeWindow(win);
    }
  }
});
