const PREF_DISABLE_OPEN_NEW_WINDOW =
  "browser.link.open_newwindow.disabled_in_fullscreen";
const TEST_FILE = "file_fullscreen-window-open.html";
const gHttpTestRoot = getRootDirectory(gTestPath).replace(
  "chrome://mochitests/content/",
  "http://127.0.0.1:8888/"
);

function openFromContent(browser, uri, title, option) {
  return SpecialPowers.spawn(
    browser,
    [JSON.stringify({ uri, title, option })],
    data => {
      const link = content.document.getElementById("test");
      link.setAttribute("data-test-param", data);
      link.click();
    }
  );
}

async function checkNewTab(win, title, features, dimensions = []) {
  const { gBrowser } = win;
  const before = dimensions.map(name => win[name]);
  const opened = BrowserTestUtils.waitForNewTab(gBrowser, null, true);
  await openFromContent(
    gBrowser.selectedBrowser,
    "data:text/html;charset=utf-8," +
      encodeURIComponent(`<!DOCTYPE html><title>${title}</title>`),
    title,
    features
  );
  const tab = await opened;
  try {
    is(
      tab.linkedBrowser.contentTitle,
      title,
      "Opened the requested page in a tab"
    );
    for (const [index, name] of dimensions.entries()) {
      is(win[name], before[index], `The request did not change ${name}`);
    }
  } finally {
    BrowserTestUtils.removeTab(tab);
  }
}

async function checkNewWindow(openWindow) {
  const opened = BrowserTestUtils.domWindowOpenedAndLoaded(null);
  await openWindow();
  const win = await opened;
  is(
    win.document.documentURI,
    AppConstants.BROWSER_CHROME_URL,
    "Opened a browser window"
  );
  await BrowserTestUtils.closeWindow(win);
}

add_task(async function test_fullscreen_window_open() {
  await SpecialPowers.pushPrefEnv({
    set: [
      [PREF_DISABLE_OPEN_NEW_WINDOW, true],
      ["security.data_uri.block_toplevel_data_uri_navigations", false],
    ],
  });
  const win = await BrowserTestUtils.openNewBrowserWindow();
  try {
    const browser = win.gBrowser.selectedBrowser;
    await BrowserTestUtils.loadURIString({
      browser,
      uriString: gHttpTestRoot + TEST_FILE,
    });
    const entered = BrowserTestUtils.waitForEvent(win, "fullscreen");
    win.BrowserCommands.fullScreen();
    await entered;

    await checkNewTab(win, "test_open", "");
    await checkNewTab(win, "test_open_with_size", "width=400,height=400");
    await checkNewTab(win, "test_open_with_pos", "top=200,left=200");
    await checkNewTab(
      win,
      "test_open_with_outerSize",
      "outerWidth=200,outerHeight=200",
      ["outerWidth", "outerHeight"]
    );
    await checkNewTab(
      win,
      "test_open_with_innerSize",
      "innerWidth=200,innerHeight=200",
      ["innerWidth", "innerHeight"]
    );
    await checkNewTab(win, "test_open_with_dialog", "dialog=yes");

    await SpecialPowers.pushPrefEnv({
      set: [
        ["browser.link.open_newwindow", Ci.nsIBrowserDOMWindow.OPEN_NEWWINDOW],
      ],
    });
    try {
      await checkNewTab(
        win,
        "test_open_when_open_new_window_by_pref",
        "width=400,height=400"
      );
    } finally {
      await SpecialPowers.popPrefEnv();
    }

    await SpecialPowers.pushPrefEnv({
      set: [[PREF_DISABLE_OPEN_NEW_WINDOW, false]],
    });
    try {
      await checkNewWindow(() =>
        openFromContent(
          browser,
          "about:blank",
          "test_open_with_pref_disabled_in_fullscreen",
          "width=400,height=400"
        )
      );
    } finally {
      await SpecialPowers.popPrefEnv();
    }

    // Test for window.open() called from chrome context.
    await checkNewWindow(() =>
      win.open("about:blank", "test_open_from_chrome", "noopener")
    );
  } finally {
    if (win.fullScreen) {
      const exited = BrowserTestUtils.waitForEvent(win, "fullscreen");
      win.BrowserCommands.fullScreen();
      await exited;
    }
    await BrowserTestUtils.closeWindow(win);
    await SpecialPowers.popPrefEnv();
  }
});
