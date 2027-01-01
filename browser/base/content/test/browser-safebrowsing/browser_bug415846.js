async function checkReportMenu(browser, url, isPhishing) {
  await loadTestPage(browser, url, isPhishing ? "deceptiveBlocked" : null);
  let menu = document.getElementById("menu_HelpPopup");
  let shown = BrowserTestUtils.waitForEvent(menu, "popupshown");
  menu.openPopup(null, "after_start", 0, 0, false, null);
  await shown;
  try {
    let report = document.getElementById(
      "menu_HelpPopup_reportPhishingtoolmenu"
    );
    let reportError = document.getElementById(
      "menu_HelpPopup_reportPhishingErrortoolmenu"
    );
    Assert.equal(
      report.hidden,
      isPhishing,
      "Offer site reporting on ordinary pages"
    );
    Assert.equal(
      reportError.hidden,
      !isPhishing,
      "Offer false positive reporting on phishing warnings"
    );
    Assert.ok(
      !(isPhishing ? reportError : report).disabled,
      "The visible report action is enabled"
    );
  } finally {
    let hidden = BrowserTestUtils.waitForEvent(menu, "popuphidden");
    menu.hidePopup();
    await hidden;
  }
}

add_task(async function testReportMenuAfterNavigation() {
  await BrowserTestUtils.withNewTab("about:blank", async browser => {
    await checkReportMenu(browser, "https://example.com/", false);
    await checkReportMenu(browser, PHISH_URL, true);
    await checkReportMenu(browser, "https://example.org/", false);
  });
});
