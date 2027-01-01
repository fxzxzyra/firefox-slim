const { ProcessHangMonitor } = ChromeUtils.importESModule(
  "resource:///modules/ProcessHangMonitor.sys.mjs"
);

const { WebExtensionPolicy } = Cu.getGlobalForObject(Services);

const ADDON_ID = "fake-addon";

class TestHangReport {
  QueryInterface = ChromeUtils.generateQI(["nsIHangReport"]);
  scriptFileName = "https://example.com/slow.js";
  hangDuration = 1000;
  actions = [];

  constructor(browser, addonId = "") {
    this.scriptBrowser = browser;
    this.addonId = addonId;
  }

  isReportForBrowserOrChildren(frameLoader) {
    return this.scriptBrowser.frameLoader === frameLoader;
  }

  userCanceled() {
    this.actions.push("cancel");
  }

  terminateScript() {
    this.actions.push("terminate");
  }

  notify() {
    Services.obs.notifyObservers(this, "process-hang-report");
  }
}

add_setup(async function () {
  // Create a fake WebExtensionPolicy that we can use for
  // the add-on hang notification.
  const uuidGen = Services.uuid;
  const uuid = uuidGen.generateUUID().number.slice(1, -1);
  let policy = new WebExtensionPolicy({
    name: "Scapegoat",
    id: ADDON_ID,
    mozExtensionHostname: uuid,
    baseURL: "file:///",
    allowedOrigins: new MatchPatternSet([]),
    localizeCallback() {},
  });
  policy.active = true;

  registerCleanupFunction(() => {
    policy.active = false;
  });
});

async function showHang(win) {
  let shown = BrowserTestUtils.waitForGlobalNotificationBar(
    win,
    "process-hang"
  );
  let report = new TestHangReport(win.gBrowser.selectedBrowser);
  report.notify();
  let notification = await shown;
  return { report, notification };
}

async function pauseHang(win) {
  let { report, notification } = await showHang(win);
  notification.closeButton.click();
  Assert.deepEqual(report.actions, [], "Waiting leaves the script running");
  return report;
}

function reportScriptAndAddon(browser) {
  let reports = [
    new TestHangReport(browser, ADDON_ID),
    new TestHangReport(browser),
  ];
  for (let report of reports) {
    report.notify();
  }
  return reports;
}

function checkTerminated(reports, reasons, waited) {
  for (let report of reports) {
    Assert.deepEqual(
      report.actions,
      ["terminate"],
      `Terminate ${report.addonId || "page"} script once`
    );
  }
  let events = Glean.slowScriptWarning.shownContent.testGetValue();
  Assert.deepEqual(events.map(e => e.extra.end_reason).sort(), reasons.sort());
  Assert.equal(events.filter(e => e.extra.uri_type == "extension").length, 1);
  Assert.equal(events.filter(e => e.extra.wait_count == "1").length, waited);
}

add_task(async function terminateScriptTest() {
  Services.fog.testResetFOG();
  let { report, notification } = await showHang(window);
  let buttons = notification.buttonContainer.getElementsByTagName("button");
  Assert.equal(buttons.length, 1, "Only one button displayed");
  buttons[0].click();
  Assert.deepEqual(report.actions, ["terminate"]);
  let events = Glean.slowScriptWarning.shownContent.testGetValue();
  Assert.equal(events.length, 1);
  Assert.equal(events[0].extra.end_reason, "user-aborted");
  Assert.greater(Number(events[0].extra.uptime), 0, "Had some uptime.");
});

function clearHang(report, waitCount) {
  Services.obs.notifyObservers(report, "clear-hang-report");
  Assert.deepEqual(report.actions, ["cancel"]);
  Assert.ok(!window.gNotificationBox.getNotificationWithValue("process-hang"));
  let events = Glean.slowScriptWarning.shownContent.testGetValue();
  Assert.equal(events.length, 1);
  Assert.equal(events[0].extra.end_reason, "cleared");
  Assert.equal(events[0].extra.wait_count, String(waitCount));
}

add_task(async function waitForScriptTest() {
  Services.fog.testResetFOG();
  let report = await pauseHang(window);
  report.notify();
  await Promise.resolve();
  Assert.deepEqual(
    report.actions,
    [],
    "A repeated report must not stop the script"
  );
  Assert.ok(
    !window.gNotificationBox.getNotificationWithValue("process-hang"),
    "A repeated report must not reopen the notification while waiting"
  );
  clearHang(report, 1);
});

add_task(async function hangGoesAwayTest() {
  Services.fog.testResetFOG();
  let { report } = await showHang(window);
  clearHang(report, 0);
});

add_task(async function terminateAtShutdown() {
  Services.fog.testResetFOG();
  let paused = await pauseHang(window);
  let active = reportScriptAndAddon(gBrowser.selectedBrowser);
  try {
    ProcessHangMonitor.onQuitApplicationGranted();
    checkTerminated(
      [paused, ...active],
      Array(3).fill("quit-application-granted"),
      1
    );

    Services.fog.testResetFOG();
    checkTerminated(
      reportScriptAndAddon(gBrowser.selectedBrowser),
      Array(2).fill("shutdown-in-progress"),
      0
    );
  } finally {
    ProcessHangMonitor._shuttingDown = false;
  }
});

add_task(async function terminateNoWindows() {
  Services.fog.testResetFOG();
  let testWin = await BrowserTestUtils.openNewBrowserWindow();
  let paused = await pauseHang(testWin);

  // Keep the harness window out of the window mediator's browser enumeration.
  let root = document.documentElement;
  let windowType = root.getAttribute("windowtype");
  root.setAttribute("windowtype", "navigator:browsertestdummy");
  try {
    let active = reportScriptAndAddon(gBrowser.selectedBrowser);
    await BrowserTestUtils.closeWindow(testWin);
    checkTerminated(
      [paused, ...active],
      ["no-windows-left", "no-windows-left", "window-closed"],
      1
    );

    Services.fog.testResetFOG();
    checkTerminated(
      reportScriptAndAddon(gBrowser.selectedBrowser),
      Array(2).fill("no-windows-left"),
      0
    );
  } finally {
    root.setAttribute("windowtype", windowType);
  }
});

add_task(async function terminateClosedWindow() {
  Services.fog.testResetFOG();
  let testWin = await BrowserTestUtils.openNewBrowserWindow();
  let paused = await pauseHang(testWin);
  let active = reportScriptAndAddon(testWin.gBrowser.selectedBrowser);
  await BrowserTestUtils.closeWindow(testWin);
  checkTerminated([paused, ...active], Array(3).fill("window-closed"), 1);
});

/**
 * Test that permitUnload (used for closing or discarding tabs) does not
 * try to talk to the hung child
 */
add_task(async function permitUnload() {
  Services.fog.testResetFOG();
  let testWin = await BrowserTestUtils.openNewBrowserWindow();
  let testTab = testWin.gBrowser.selectedTab;

  // Ensure we don't close the window:
  BrowserTestUtils.addTab(testWin.gBrowser, "about:blank");

  // Set up the test tab and another tab so we can check what happens when
  // they are closed:
  let otherTab = BrowserTestUtils.addTab(testWin.gBrowser, "about:blank");
  let unloadRequests = [];
  for (let tab of [testTab, otherTab]) {
    let browser = tab.linkedBrowser;
    // Fake before unload state:
    Object.defineProperty(browser, "hasBeforeUnload", { value: true });
    browser.asyncPermitUnload = () => {
      unloadRequests.push(browser);
      return Promise.resolve({ permitUnload: true });
    };
  }

  let report = await pauseHang(testWin);
  let otherBrowser = otherTab.linkedBrowser;
  BrowserTestUtils.removeTab(otherTab);
  BrowserTestUtils.removeTab(testTab);
  Assert.equal(unloadRequests.length, 1);
  Assert.equal(
    unloadRequests[0],
    otherBrowser,
    "Only the responsive tab was asked to unload"
  );

  await BrowserTestUtils.closeWindow(testWin);
  Assert.deepEqual(report.actions, ["terminate"]);

  const events = Glean.slowScriptWarning.shownContent.testGetValue();
  is(events.length, 1, "Recorded one event for the hang.");
  is(
    events[0].extra.end_reason,
    "window-closed",
    "The hang was dismissed on window close."
  );
});
