/* Any copyright is dedicated to the Public Domain.
   http://creativecommons.org/publicdomain/zero/1.0/ */

add_task(function test_auth_prompt_browser_context() {
  const factory = Cc["@mozilla.org/embedcomp/window-watcher;1"].getService(
    Ci.nsIPromptFactory
  );
  const windowlessBrowser = Services.appShell.createWindowlessBrowser(true);
  try {
    const browser = windowlessBrowser.document.createElement("iframe");
    for (const iid of [Ci.nsIAuthPrompt, Ci.nsIAuthPrompt2]) {
      const prompt = factory.getPrompt(null, iid);
      const context = prompt.QueryInterface(Ci.nsIAuthPromptContext);
      Assert.equal(context.browser, null);
      context.browser = browser;
      Assert.equal(context.browser, browser);

      const next = factory.getPrompt(null, iid);
      Assert.equal(next.QueryInterface(Ci.nsIAuthPromptContext).browser, null);
      Assert.equal(context.browser, browser);
      context.browser = null;
      Assert.equal(context.browser, null);
    }
  } finally {
    windowlessBrowser.close();
  }
});

add_task(function test_auth_prompt_rejects_unowned_content_window() {
  const { getAuthPrompter } = ChromeUtils.importESModule(
    "moz-src:///toolkit/components/prompts/src/AuthPrompter.sys.mjs"
  );
  const windowlessBrowser = Services.appShell.createWindowlessBrowser(false);
  try {
    Assert.throws(
      () =>
        getAuthPrompter(
          windowlessBrowser.document.defaultView,
          Ci.nsIAuthPrompt2
        ),
      error => error.result === Cr.NS_ERROR_NOT_AVAILABLE,
      "An unowned content window must not become a global authentication prompt"
    );
  } finally {
    windowlessBrowser.close();
  }
});
