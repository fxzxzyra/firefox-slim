add_task(async function testHostnameException() {
  await BrowserTestUtils.withNewTab("about:blank", async browser => {
    await SpecialPowers.pushPrefEnv({
      set: [
        [
          "urlclassifier.skipHostnames",
          "example.com,www.ItIsaTrap.org,example.net",
        ],
      ],
    });
    await loadTestPage(browser, MALWARE_URL);

    await SpecialPowers.popPrefEnv();
    await loadTestPage(browser, MALWARE_URL, "malwareBlocked");
  });
});
