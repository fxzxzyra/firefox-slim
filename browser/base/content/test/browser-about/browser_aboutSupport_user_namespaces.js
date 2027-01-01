/* Any copyright is dedicated to the Public Domain.
   https://creativecommons.org/publicdomain/zero/1.0/ */

"use strict";

add_task(async function test_user_namespaces() {
  if (!AppConstants.MOZ_SANDBOX) {
    await BrowserTestUtils.withNewTab("about:support", async browser => {
      await SpecialPowers.spawn(browser, [], () => {
        ok(
          !content.document.getElementById("sandbox"),
          "Builds without sandbox support omit the sandbox section"
        );
      });
    });
    return;
  }

  const sysinfo = Services.sysinfo.QueryInterface(Ci.nsIWritablePropertyBag2);
  const packaged = sysinfo.getPropertyAsBool("isPackagedApp");
  const available = sysinfo.getPropertyAsBool("hasUserNamespaces");
  try {
    for (const isPackaged of [false, true]) {
      sysinfo.setPropertyAsBool("isPackagedApp", isPackaged);
      for (const hasNamespaces of [false, true]) {
        sysinfo.setPropertyAsBool("hasUserNamespaces", hasNamespaces);
        await BrowserTestUtils.withNewTab("about:support", async browser => {
          await SpecialPowers.spawn(
            browser,
            [isPackaged, hasNamespaces],
            async (isPackage, supported) => {
              const cell = await ContentTaskUtils.waitForCondition(
                () =>
                  content.document.querySelector(
                    '#sandbox-tbody th[data-l10n-id="has-user-namespaces"] + td'
                  ),
                "Wait for the user namespace diagnostic"
              );
              const link = cell.querySelector("a");
              if (!supported && !isPackage) {
                ok(
                  link?.href.endsWith(
                    "/install-firefox-linux#w_install-firefox-from-mozilla-builds"
                  ),
                  "An unpackaged browser without namespaces offers installation help"
                );
              } else {
                ok(!link, "Installation help is not applicable");
                is(cell.textContent, String(supported), "Reports actual support");
              }
            }
          );
        });
      }
    }
  } finally {
    sysinfo.setPropertyAsBool("hasUserNamespaces", available);
    sysinfo.setPropertyAsBool("isPackagedApp", packaged);
  }
});
