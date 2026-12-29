/* Any copyright is dedicated to the Public Domain.
   https://creativecommons.org/publicdomain/zero/1.0/ */

"use strict";

const { PromptTestUtils } = ChromeUtils.importESModule(
  "resource://testing-common/PromptTestUtils.sys.mjs"
);

add_setup(async () => {
  await SpecialPowers.pushPrefEnv({
    set: [["dom.require_user_interaction_for_beforeunload", false]],
  });

  await initGroupDatabase();

  // Create some profiles to ensure everything works properly.
  await SelectableProfileService.init();
  let profileData = {
    name: "Other Profile",
    avatar: "book",
    themeId: "default",
    themeFg: "var(--text-color)",
    themeBg: "var(--background-color-box)",
    path: "somewhere",
  };
  await SelectableProfileService.insertProfile(profileData);

  registerCleanupFunction(async () => {
    await SpecialPowers.popPrefEnv();
  });
});

async function checkEmptyNamePrompt(url, method, leave) {
  await Services.fog.testFlushAllChildren();
  Services.fog.testResetFOG();
  Services.telemetry.clearEvents();

  await SpecialPowers.pushPrefEnv({
    set: [["browser.profiles.profile-name.updated", false]],
  });
  try {
    await BrowserTestUtils.withNewTab(url, async browser => {
      await SpecialPowers.spawn(browser, [], async () => {
        const card = content.document.querySelector(
          "new-profile-card, edit-profile-card"
        ).wrappedJSObject;
        await ContentTaskUtils.waitForCondition(() => card.initialized);
        await card.updateComplete;
        card.nameInput.value = "";
      });

      try {
        const prompt = PromptTestUtils.handleNextPrompt(
          browser,
          {
            modalType: Services.prompt.MODAL_TYPE_CONTENT,
            promptType: "confirmEx",
          },
          { buttonNumClick: leave ? 0 : 1 }
        );
        const { permitUnload } = await browser.asyncPermitUnload();
        await prompt;
        Assert.equal(
          permitUnload,
          leave,
          "The choice controls whether the page can unload"
        );
        Assert.equal(
          Services.prefs.getBoolPref("browser.profiles.profile-name.updated"),
          leave,
          "Only leaving accepts the default profile name"
        );
        await assertGlean(
          "profiles",
          method,
          "alert",
          leave ? "leave" : "cancel"
        );
      } finally {
        await SpecialPowers.spawn(browser, [], () => {
          const card = content.document.querySelector(
            "new-profile-card, edit-profile-card"
          );
          content.removeEventListener("beforeunload", card);
        });
      }
    });
  } finally {
    await SpecialPowers.popPrefEnv();
  }
}

add_task(async function test_newprofile_page_beforeunload_empty_name_accept() {
  await checkEmptyNamePrompt("about:newprofile", "new", true);
});

add_task(async function test_newprofile_page_beforeunload_empty_name_cancel() {
  await checkEmptyNamePrompt("about:newprofile", "new", false);
});

add_task(async function test_editprofile_page_beforeunload_empty_name_accept() {
  await checkEmptyNamePrompt("about:editprofile", "existing", true);
});

add_task(async function test_editprofile_page_beforeunload_empty_name_cancel() {
  await checkEmptyNamePrompt("about:editprofile", "existing", false);
});
