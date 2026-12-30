/* Any copyright is dedicated to the Public Domain.
   https://creativecommons.org/publicdomain/zero/1.0/ */

"use strict";

const TEST_URL = "https://example.com/";

async function shareCurrentPage(browser) {
  const panel = await openSharePanel(window);
  const qrCodeButton = panel.querySelector("#share-panel-qr-code");

  ok(BrowserTestUtils.isVisible(qrCodeButton), "QR Code button is visible");

  const panelHidden = BrowserTestUtils.waitForEvent(panel, "popuphidden");

  EventUtils.synthesizeMouseAtCenter(qrCodeButton, {});

  await panelHidden;
  is(panel.state, "closed", "Share panel is closed");

  const dialog = await waitForQrCodeDialog(browser);
  const doc = dialog._frame.contentDocument;
  is(
    doc.getElementById("qrcode-url").textContent,
    TEST_URL,
    "Shared the current page"
  );
  dialog._frame.contentWindow.close();
}

add_task(async function test_QRCode() {
  await BrowserTestUtils.withNewTab(TEST_URL, shareCurrentPage);
});

add_task(async function test_QRCode_with_multiple_tabs_selected() {
  await BrowserTestUtils.withNewTab("https://example.org/", async other => {
    await BrowserTestUtils.withNewTab(TEST_URL, async browser => {
      try {
        gBrowser.addToMultiSelectedTabs(gBrowser.getTabForBrowser(other));
        gBrowser.addToMultiSelectedTabs(gBrowser.selectedTab);
        is(gBrowser.selectedTabs.length, 2, "Two tabs are selected");
        await shareCurrentPage(browser);
      } finally {
        gBrowser.clearMultiSelectedTabs();
      }
    });
  });
});
