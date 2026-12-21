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

add_task(async function test_proxy_credentials() {
  do_get_profile();
  const { ProxyCredentials } = ChromeUtils.importESModule(
    "moz-src:///toolkit/components/prompts/src/ProxyCredentials.sys.mjs"
  );
  const { getAuthPrompter } = ChromeUtils.importESModule(
    "moz-src:///toolkit/components/prompts/src/AuthPrompter.sys.mjs"
  );
  Services.prefs.setBoolPref("network.proxy.autologin", true);
  registerCleanupFunction(async () => {
    Services.prefs.clearUserPref("network.proxy.autologin");
    await ProxyCredentials.clear();
  });
  const channel = {
    proxyInfo: { type: "http", host: "proxy.example", port: 8080 },
    loadInfo: { originAttributes: { privateBrowsingId: 0 } },
  };
  const authInfo = {
    flags: Ci.nsIAuthInformation.AUTH_PROXY,
    realm: "proxy-realm",
    authenticationScheme: "basic",
    username: "proxy-üser",
    password: "proxy-sëcret",
    domain: "",
  };
  await ProxyCredentials.save(channel, authInfo);
  const stored = JSON.stringify(await IOUtils.readJSON(ProxyCredentials.path));
  Assert.ok(
    !stored.includes(authInfo.password),
    "Stored credentials are encrypted"
  );
  Assert.ok(
    !stored.includes(authInfo.username),
    "Stored usernames are encrypted"
  );
  const empty = () => ({ ...authInfo, username: "", password: "" });
  const restored = empty();
  Assert.ok(
    await getAuthPrompter(null, Ci.nsIAuthPrompt2).promptAuthInternal(
      channel,
      Ci.nsIAuthPrompt2.LEVEL_NONE,
      restored
    ),
    "Saved proxy credentials bypass the interactive prompt"
  );
  Assert.equal(restored.username, authInfo.username);
  Assert.equal(restored.password, authInfo.password);
  Assert.ok(
    !(await ProxyCredentials.fill(channel, { ...empty(), realm: "other" }))
  );
  Assert.ok(
    !(await ProxyCredentials.fill(
      { ...channel, proxyInfo: { ...channel.proxyInfo, port: 8081 } },
      empty()
    ))
  );
  Assert.ok(
    !(await ProxyCredentials.fill(channel, {
      ...empty(),
      flags: Ci.nsIAuthInformation.AUTH_HOST,
    }))
  );
  const privateChannel = {
    ...channel,
    loadInfo: { originAttributes: { privateBrowsingId: 1 } },
  };
  Assert.ok(!(await ProxyCredentials.fill(privateChannel, empty())));
  await ProxyCredentials.save(privateChannel, {
    ...authInfo,
    password: "private",
  });
  const normal = empty();
  Assert.ok(await ProxyCredentials.fill(channel, normal));
  Assert.equal(
    normal.password,
    authInfo.password,
    "Private browsing does not overwrite normal credentials"
  );
  Services.prefs.setBoolPref("network.proxy.autologin", false);
  Assert.ok(!(await ProxyCredentials.fill(channel, empty())));
  await ProxyCredentials.save(channel, { ...authInfo, password: "disabled" });
  Services.prefs.setBoolPref("network.proxy.autologin", true);
  const unchanged = empty();
  Assert.ok(await ProxyCredentials.fill(channel, unchanged));
  Assert.equal(unchanged.password, authInfo.password);
  Assert.ok(
    !(await ProxyCredentials.fill(channel, {
      ...empty(),
      flags: authInfo.flags | Ci.nsIAuthInformation.PREVIOUS_FAILED,
    }))
  );
  Assert.ok(
    !(await ProxyCredentials.fill(channel, empty())),
    "Failed credentials are discarded"
  );
  const saving = ProxyCredentials.save(channel, authInfo);
  const clearing = ProxyCredentials.clear();
  await Promise.all([saving, clearing]);
  Assert.ok(!(await IOUtils.exists(ProxyCredentials.path)));
  Assert.ok(!(await ProxyCredentials.fill(channel, empty())));
});
