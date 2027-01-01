/* Tests the focus behavior of the Trust Panel. */

add_setup(async function () {
  await SpecialPowers.pushPrefEnv({ set: [["accessibility.tabfocus", 7]] });
});

async function focusSiteButton(id) {
  gURLBar.inputField.focus();
  is(document.activeElement, gURLBar.inputField, "urlbar should be focused");
  const focused = BrowserTestUtils.waitForEvent(
    document.getElementById(id),
    "focus"
  );
  EventUtils.synthesizeKey("VK_TAB", { shiftKey: true });
  ok(document.activeElement.classList.contains("searchmode-switcher"));
  EventUtils.synthesizeKey("ArrowRight");
  await focused;
}

function waitForTrustPanel() {
  return BrowserTestUtils.waitForEvent(
    window,
    "popupshown",
    true,
    event => event.target.id == "trustpanel-popup"
  );
}

// Access the trustpanel via mouseclick. Focus should not be moved inside.
add_task(async function testTrustPanelFocusClick() {
  await BrowserTestUtils.withNewTab("https://example.com", async function () {
    await UrlbarTestUtils.openTrustPanel(window);
    isnot(Services.focus.focusedElement.id, "trustpanel-popup-connection");
    await UrlbarTestUtils.closeTrustPanel(window);
  });
});

// Access the trustpanel via keyboard. Focus should be moved inside.
add_task(async function testTrustPanelFocusKeyboard() {
  await BrowserTestUtils.withNewTab("https://example.com", async function () {
    await focusSiteButton("trust-icon-container");
    let shown = waitForTrustPanel();
    EventUtils.synthesizeKey("KEY_Enter");
    await shown;
    const connection = document.getElementById("trustpanel-popup-connection");
    is(Services.focus.focusedElement, connection);

    const security = document.getElementById(
      "trustpanel-securityInformationView"
    );
    const detailsShown = BrowserTestUtils.waitForEvent(security, "ViewShown");
    EventUtils.synthesizeKey(" ");
    await detailsShown;

    async function tabToNextControl() {
      const focused = BrowserTestUtils.waitForEvent(security, "focusin");
      EventUtils.synthesizeKey("KEY_Tab");
      await focused;
    }

    const rootHelp = document.getElementById(
      "trustpanel-security-custom-root-learn-more"
    );
    is(
      Services.focus.focusedElement,
      rootHelp,
      "Custom root help receives focus on the test site"
    );
    await tabToNextControl();
    is(
      Services.focus.focusedElement,
      document.getElementById("trustpanel-siteinformation-morelink"),
      "Site information is reachable"
    );
    await tabToNextControl();
    is(
      Services.focus.focusedElement,
      security.querySelector(".subviewbutton-back"),
      "Back is reachable"
    );
    const mainShown = BrowserTestUtils.waitForEvent(
      document.getElementById("trustpanel-popup-mainView"),
      "ViewShown"
    );
    EventUtils.synthesizeKey("KEY_Enter");
    await mainShown;
    is(
      Services.focus.focusedElement,
      connection,
      "Back restores focus to the connection button"
    );
    await UrlbarTestUtils.closeTrustPanel(window);
  });
});

add_task(async function testInternalPageIdentityKeyboard() {
  await BrowserTestUtils.withNewTab("about:preferences", async function () {
    await focusSiteButton("identity-icon-box");
    const shown = waitForTrustPanel();
    EventUtils.synthesizeKey(" ");
    await shown;
    ok(
      document.getElementById("trustpanel-toggle").disabled,
      "Tracking protection cannot be changed for an internal page"
    );
    await UrlbarTestUtils.closeTrustPanel(window);
  });
});
