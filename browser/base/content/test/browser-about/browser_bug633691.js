/* Any copyright is dedicated to the Public Domain.
 * http://creativecommons.org/publicdomain/zero/1.0/
 */

add_task(async function test_frame_advanced_panel() {
  for (const useCard of [false, true]) {
    await SpecialPowers.pushPrefEnv({
      set: [["security.certerrors.felt-privacy-v1", useCard]],
    });
    let tab;
    try {
      tab = await openErrorPage("https://expired.example.com/", true);
      const frame = tab.linkedBrowser.browsingContext.children[0];
      await SpecialPowers.spawn(frame, [useCard], async cardLayout => {
        const doc = content.document;
        Assert.ok(
          doc.documentURI.startsWith("about:certerror"),
          "The frame loaded a certificate error"
        );
        if (cardLayout) {
          const card = doc.querySelector("net-error-card").wrappedJSObject;
          await card.updateComplete;
          Assert.ok(card.advancedButton, "Advanced details are available");
          Assert.ok(
            !card.advancedContainer,
            "Advanced details are collapsed by default"
          );
        } else {
          const panel = doc.getElementById("badCertAdvancedPanel");
          Assert.ok(panel, "Advanced details are available");
          Assert.ok(
            ContentTaskUtils.isHidden(panel),
            "Advanced details are collapsed by default"
          );
        }
      });
    } finally {
      if (tab) {
        BrowserTestUtils.removeTab(tab);
      }
      await SpecialPowers.popPrefEnv();
    }
  }
});
