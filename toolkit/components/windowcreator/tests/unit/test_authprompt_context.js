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

add_task(async function test_auth_prompt_reuse_after_context_change() {
  const { getAuthPrompter } = ChromeUtils.importESModule(
    "moz-src:///toolkit/components/prompts/src/AuthPrompter.sys.mjs"
  );
  const prompter = getAuthPrompter(null, Ci.nsIAuthPrompt2);
  const channel = { URI: Services.io.newURI("https://example.org/") };
  const windowless = Services.appShell.createWindowlessBrowser(true);
  let prompts = 0;
  const first = Promise.withResolvers();
  prompter.promptAuthInternal = () => {
    prompts++;
    return prompts == 1 ? first.promise : false;
  };

  function request() {
    return new Promise(resolve => {
      prompter.asyncPromptAuth(
        channel,
        {
          onAuthAvailable: () => resolve(true),
          onAuthCancelled: () => resolve(false),
        },
        null,
        Ci.nsIAuthPrompt2.LEVEL_NONE,
        { flags: Ci.nsIAuthInformation.AUTH_HOST, realm: "shared" }
      );
    });
  }

  try {
    const globalRequest = request();
    prompter.browser = windowless.document.createElement("iframe");
    const tabRequest = request();
    Assert.equal(prompts, 1, "The tab reuses the pending window prompt");
    first.resolve(true);
    Assert.ok(await globalRequest);
    Assert.ok(await tabRequest);

    const next = request();
    Assert.equal(prompts, 2, "A completed window prompt cannot be reused");
    Assert.ok(!(await next), "The next request gets its own cancellation");
  } finally {
    windowless.close();
  }
});
