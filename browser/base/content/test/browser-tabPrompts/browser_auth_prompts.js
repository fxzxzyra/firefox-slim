/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

"use strict";

const { PromptTestUtils } = ChromeUtils.importESModule(
  "resource://testing-common/PromptTestUtils.sys.mjs"
);

const AUTH_URL =
  getRootDirectory(gTestPath).replace(
    "chrome://mochitests/content",
    "https://example.com"
  ) + "auth-route.sjs";
const OTHER_AUTH_URL = AUTH_URL.replace("example.com", "example.org");

async function startAuth(browser, url) {
  const prompt = PromptTestUtils.waitForPrompt(browser, {
    modalType: Ci.nsIPrompt.MODAL_TYPE_TAB,
    promptType: "promptUserAndPass",
  });
  const loaded = BrowserTestUtils.browserLoaded(browser, { wantLoad: url });
  BrowserTestUtils.startLoadingURIString(browser, url);
  return { browser, dialog: await prompt, loaded };
}

add_task(async function test_auth_selects_background_tab() {
  const tab = BrowserTestUtils.addTab(gBrowser);
  try {
    const browser = tab.linkedBrowser;
    // Finish the initial navigation so it can't dismiss the new prompt.
    await BrowserTestUtils.browserLoaded(browser, { wantLoad: "about:blank" });
    Assert.notEqual(gBrowser.selectedTab, tab);
    const { dialog, loaded } = await startAuth(browser, AUTH_URL);
    Assert.equal(gBrowser.selectedTab, tab, "Select the tab requesting auth");
    await PromptTestUtils.handlePrompt(dialog, { buttonNumClick: 1 });
    await loaded;
  } finally {
    BrowserTestUtils.removeTab(tab);
  }
});

add_task(async function test_auth_rate_limit() {
  await BrowserTestUtils.withNewTab("https://example.com", async browser => {
    let prompts = 0;
    function cancelAuth(subject) {
      const dialog = subject.Dialog;
      if (
        subject.opener === window &&
        dialog.args.modalType === Ci.nsIPrompt.MODAL_TYPE_TAB &&
        dialog.args.promptType === "promptUserAndPass"
      ) {
        prompts++;
        executeSoon(() => dialog.ui.button1.click());
      }
    }

    async function loadFrame(url) {
      await SpecialPowers.spawn(browser, [url], async src => {
        const frame = content.document.createElement("iframe");
        frame.src = src;
        const loaded = ContentTaskUtils.waitForEvent(frame, "load");
        content.document.body.appendChild(frame);
        await loaded;
        frame.remove();
      });
    }

    await SpecialPowers.pushPrefEnv({
      set: [["prompts.authentication_dialog_abuse_limit", 2]],
    });
    Services.obs.addObserver(cancelAuth, "common-dialog-loaded");
    try {
      await BrowserTestUtils.loadURIString({ browser, uriString: AUTH_URL });
      Assert.equal(prompts, 1);
      for (let i = 0; i < 2; i++) {
        const loaded = BrowserTestUtils.browserLoaded(browser);
        await SpecialPowers.spawn(browser, [], () => {
          content.location.reload();
        });
        await loaded;
        Assert.equal(
          prompts,
          2,
          "Content reloads respect the cancellation limit"
        );
      }

      const reload = document.getElementById("reload-button");
      await TestUtils.waitForCondition(() => !reload.hasAttribute("disabled"));
      let loaded = BrowserTestUtils.browserLoaded(browser);
      reload.click();
      await loaded;
      Assert.equal(prompts, 3, "User reload resets the limit");

      await BrowserTestUtils.loadURIString({
        browser,
        uriString: "https://example.com/",
      });
      await loadFrame(AUTH_URL);
      Assert.equal(prompts, 4, "A frame can use the remaining attempt");
      await loadFrame(AUTH_URL);
      await loadFrame(OTHER_AUTH_URL);
      Assert.equal(prompts, 4, "Frames share the top-level site's limit");

      loaded = BrowserTestUtils.browserLoaded(browser);
      gURLBar.value = AUTH_URL;
      gURLBar.focus();
      EventUtils.synthesizeKey("KEY_Enter");
      await loaded;
      Assert.equal(prompts, 5, "Address bar navigation resets the limit");
    } finally {
      Services.obs.removeObserver(cancelAuth, "common-dialog-loaded");
      await SpecialPowers.popPrefEnv();
    }
  });
});

add_task(async function test_auth_prompts_are_per_tab() {
  const tabs = [];
  async function finish(request, accept) {
    await PromptTestUtils.handlePrompt(
      request.dialog,
      accept
        ? { loginInput: "guest", passwordInput: "guest" }
        : { buttonNumClick: 1 }
    );
    await request.loaded;
    const status = await SpecialPowers.spawn(request.browser, [], () => {
      return content.docShell.currentDocumentChannel.QueryInterface(
        Ci.nsIHttpChannel
      ).responseStatus;
    });
    Assert.equal(
      status,
      accept ? 200 : 401,
      "Only the chosen tab authenticates"
    );
  }

  try {
    const requests = [];
    for (const url of [AUTH_URL, OTHER_AUTH_URL, OTHER_AUTH_URL]) {
      const tab = await BrowserTestUtils.openNewForegroundTab(gBrowser);
      tabs.push(tab);
      requests.push(await startAuth(tab.linkedBrowser, url));
    }
    // Resolve out of order, with different choices for the same realm.
    await finish(requests[1], true);
    await finish(requests[0], true);
    await finish(requests[2], false);
  } finally {
    for (const tab of tabs) {
      BrowserTestUtils.removeTab(tab);
    }
    await new Promise(resolve => {
      Services.clearData.deleteData(
        Ci.nsIClearDataService.CLEAR_AUTH_CACHE,
        resolve
      );
    });
  }
});
