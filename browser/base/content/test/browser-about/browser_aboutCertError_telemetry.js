/* Any copyright is dedicated to the Public Domain.
 * http://creativecommons.org/publicdomain/zero/1.0/ */

"use strict";

requestLongerTimeout(4);

const BAD_CERT = "https://expired.example.com/";

async function clickCertificateAction(useCard, action) {
  const doc = content.document;
  const card = useCard
    ? doc.querySelector("net-error-card").wrappedJSObject
    : null;
  await card?.getUpdateComplete();
  const advanced = card
    ? card.advancedButton
    : doc.getElementById("advancedButton");
  if (action !== "advancedButton" && action !== "returnButton") {
    advanced.click();
    await card?.getUpdateComplete();
  }
  if (action.startsWith("copy")) {
    const code = card ? card.errorCode : doc.getElementById("errorCode");
    code.click();
    await card?.getUpdateComplete();
  }
  const button = await ContentTaskUtils.waitForCondition(() => {
    const el = card ? card[action] : doc.getElementById(action);
    return el && ContentTaskUtils.isVisible(el) && !el.disabled && el;
  }, "Waiting for " + action);
  button.scrollIntoView();
  EventUtils.synthesizeMouseAtCenter(button, {}, content);
}

async function checkClick(useCard, useFrame, action, metric) {
  await Services.fog.testFlushAllChildren();
  Services.fog.testResetFOG();
  const tab = await openErrorPage(BAD_CERT, useFrame);
  let helpTab;
  const grantException =
    action === "exceptionButton" || action === "exceptionDialogButton";
  try {
    const browser = tab.linkedBrowser;
    const context = browser.browsingContext;
    const opened =
      action === "learnMoreLink" && BrowserTestUtils.waitForNewTab(gBrowser);
    const loaded =
      grantException &&
      BrowserTestUtils.browserLoaded(browser, false, BAD_CERT);
    await SpecialPowers.spawn(
      useFrame ? context.children[0] : context,
      [useCard, action],
      clickCertificateAction
    );
    if (opened) {
      helpTab = await opened;
    }
    if (loaded) {
      await loaded;
    }
    const events = await TestUtils.waitForCondition(async () => {
      await Services.fog.testFlushAllChildren();
      const recorded = metric.testGetValue();
      return recorded?.length && recorded;
    }, "Waiting for the click on " + action);
    Assert.equal(events.length, 1, action + " records one event");
    Assert.equal(events[0].extra.is_frame, String(useFrame));
    Assert.equal(events[0].extra.value, "SEC_ERROR_EXPIRED_CERTIFICATE");
  } finally {
    if (helpTab) {
      BrowserTestUtils.removeTab(helpTab);
    }
    BrowserTestUtils.removeTab(tab);
    if (grantException) {
      Cc["@mozilla.org/security/certoverride;1"]
        .getService(Ci.nsICertOverrideService)
        .clearValidityOverride(new URL(BAD_CERT).hostname, -1, {});
    }
  }
}

add_task(async function test_certificateClicks() {
  const metrics = Glean.securityUiCerterror;
  for (const useCard of [false, true]) {
    await SpecialPowers.pushPrefEnv({
      set: [["security.certerrors.felt-privacy-v1", useCard]],
    });
    try {
      for (const useFrame of [false, true]) {
        const actions = [
          ["advancedButton", metrics.clickAdvancedButton],
          ["learnMoreLink", metrics.clickLearnMoreLink],
          ["errorCode", metrics.clickErrorCodeLink],
          [
            useCard ? "copyButtonTop" : "copyToClipboardTop",
            metrics.clickClipboardButtonTop,
          ],
          [
            useCard ? "copyButtonBot" : "copyToClipboardBottom",
            metrics.clickClipboardButtonBot,
          ],
          [
            useCard ? "returnButton" : "advancedPanelReturnButton",
            metrics.clickReturnButtonAdv,
          ],
        ];
        if (!useCard) {
          actions.push(["returnButton", metrics.clickReturnButtonTop]);
        }
        if (!useFrame) {
          actions.push([
            useCard ? "exceptionButton" : "exceptionDialogButton",
            metrics.clickExceptionButton,
          ]);
        }
        for (const [action, metric] of actions) {
          await checkClick(useCard, useFrame, action, metric);
        }
      }
    } finally {
      await SpecialPowers.popPrefEnv();
    }
  }
});
