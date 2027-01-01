async function checkOverride(url, error, allowOverride) {
  await SpecialPowers.pushPrefEnv({
    set: [["browser.safebrowsing.allowOverride", allowOverride]],
  });
  await BrowserTestUtils.withNewTab("about:blank", async browser => {
    await loadTestPage(browser, url, error);
    let hasOverride = await SpecialPowers.spawn(
      browser,
      [],
      () => !!content.document.getElementById("ignore_warning_link")
    );
    Assert.equal(
      hasOverride,
      allowOverride,
      "Warning override respects the preference"
    );
  });
  await SpecialPowers.popPrefEnv();
}

add_task(async function testMalware() {
  await checkOverride(MALWARE_URL, "malwareBlocked", true);
  await checkOverride(MALWARE_URL, "malwareBlocked", false);
});

add_task(async function testUnwanted() {
  await checkOverride(
    "https://www.itisatrap.org/firefox/unwanted.html",
    "unwantedBlocked",
    false
  );
});

add_task(async function testPhishing() {
  await checkOverride(PHISH_URL, "deceptiveBlocked", true);
});
