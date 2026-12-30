/* Any copyright is dedicated to the Public Domain.
 * http://creativecommons.org/publicdomain/zero/1.0/ */

add_task(async function checkIdentityOfAboutSupport() {
  const identityBox = document.getElementById("identity-box");
  await BrowserTestUtils.withNewTab("https://example.com/", async () => {
    const webTab = gBrowser.selectedTab;
    await BrowserTestUtils.withNewTab("about:support", async () => {
      const supportTab = gBrowser.selectedTab;
      ok(identityBox.classList.contains("chromeUI"), "Internal page identity");
      await BrowserTestUtils.switchTab(gBrowser, webTab);
      ok(!identityBox.classList.contains("chromeUI"), "Web page identity");
      await BrowserTestUtils.switchTab(gBrowser, supportTab);
      ok(identityBox.classList.contains("chromeUI"), "Internal identity restored");
    });
  });
});
