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

add_task(async function test_proxy_credential_time_ranges() {
  do_get_profile();
  const { ProxyCredentials } = ChromeUtils.importESModule(
    "moz-src:///toolkit/components/prompts/src/ProxyCredentials.sys.mjs"
  );
  const { sinon } = ChromeUtils.importESModule(
    "resource://testing-common/Sinon.sys.mjs"
  );
  const boundary = Date.now();
  const clock = sinon.stub(Cu.getGlobalForObject(ProxyCredentials).Date, "now");
  registerCleanupFunction(async () => {
    clock.restore();
    Services.prefs.clearUserPref("network.proxy.autologin");
    await ProxyCredentials.clear();
  });
  Services.prefs.setBoolPref("network.proxy.autologin", true);
  await ProxyCredentials.clear();
  const channel = {
    proxyInfo: { type: "http", host: "proxy.example", port: 8080 },
    loadInfo: { originAttributes: { privateBrowsingId: 0 } },
  };
  const auth = realm => ({
    flags: Ci.nsIAuthInformation.AUTH_PROXY,
    realm,
    authenticationScheme: "basic",
    username: "proxy-user",
    password: "proxy-secret",
    domain: "",
  });
  clock.returns(boundary - 1000);
  await ProxyCredentials.save(channel, auth("legacy"));
  const data = await IOUtils.readJSON(ProxyCredentials.path);
  const sdr = Cc["@mozilla.org/security/sdr;1"].getService(
    Ci.nsISecretDecoderRing
  );
  for (const key of Object.keys(data.credentials)) {
    const [plaintext] = await sdr.asyncDecryptStrings([data.credentials[key]]);
    const record = JSON.parse(plaintext);
    delete record.modifiedAt;
    [data.credentials[key]] = await sdr.asyncEncryptStrings([
      JSON.stringify(record),
    ]);
  }
  await IOUtils.writeJSON(ProxyCredentials.path, data);
  await ProxyCredentials.save(channel, auth("older"));
  clock.returns(boundary);
  await ProxyCredentials.save(channel, auth("recent"));

  await Assert.rejects(
    ProxyCredentials.clear({ since: new Date(NaN) }),
    /Invalid credential removal date/,
    "Invalid dates do not clear credentials"
  );
  for (const since of [
    boundary + 1,
    new Date(boundary + 1),
    new Date(boundary + 1).toISOString(),
  ]) {
    await ProxyCredentials.clear({ since });
    Assert.ok(
      await ProxyCredentials.fill(channel, auth("recent")),
      "A future cutoff preserves credentials for every supported date form"
    );
  }
  await ProxyCredentials.clear({ since: new Date(boundary) });
  Assert.ok(
    !(await ProxyCredentials.fill(channel, auth("recent"))),
    "The cutoff includes credentials saved at that time"
  );
  Assert.ok(
    await ProxyCredentials.fill(channel, auth("older")),
    "Older credentials survive bounded cleanup"
  );
  Assert.ok(
    await ProxyCredentials.fill(channel, auth("legacy")),
    "Existing credentials without timestamps survive bounded cleanup"
  );

  clock.returns(boundary + 1000);
  await ProxyCredentials.save(channel, {
    ...auth("older"),
    password: "updated",
  });
  await ProxyCredentials.clear({ since: new Date(boundary).toISOString() });
  Assert.ok(
    !(await ProxyCredentials.fill(channel, auth("older"))),
    "Updated credentials enter the removal range"
  );
  await ProxyCredentials.clear({ since: new Date(0) });
  Assert.ok(
    !(await IOUtils.exists(ProxyCredentials.path)),
    "Unbounded cleanup removes all credential records"
  );
});

add_task(async function test_proxy_credentials_reject_unknown_store_version() {
  do_get_profile();
  const { ProxyCredentials } = ChromeUtils.importESModule(
    "moz-src:///toolkit/components/prompts/src/ProxyCredentials.sys.mjs"
  );
  Services.prefs.setBoolPref("network.proxy.autologin", true);
  registerCleanupFunction(async () => {
    Services.prefs.clearUserPref("network.proxy.autologin");
    await ProxyCredentials.clear();
  });
  await ProxyCredentials.clear();

  const channel = {
    proxyInfo: { type: "http", host: "proxy.example", port: 8080 },
    loadInfo: { originAttributes: { privateBrowsingId: 0 } },
  };
  const authInfo = {
    flags: Ci.nsIAuthInformation.AUTH_PROXY,
    realm: "proxy-realm",
    authenticationScheme: "basic",
    username: "proxy-user",
    password: "proxy-secret",
    domain: "",
  };
  await IOUtils.writeJSON(ProxyCredentials.path, {
    version: 2,
    credentials: { futureRecord: "opaque-data" },
    metadata: { retained: true },
  });
  const original = await IOUtils.readUTF8(ProxyCredentials.path);

  for (const operation of [
    () => ProxyCredentials.fill(channel, { ...authInfo }),
    () => ProxyCredentials.save(channel, authInfo),
    () => ProxyCredentials.clear({ since: new Date(1) }),
  ]) {
    await Assert.rejects(
      operation(),
      /Unsupported proxy credential store/,
      "Unsupported versions reject operations that interpret stored records"
    );
    Assert.equal(
      await IOUtils.readUTF8(ProxyCredentials.path),
      original,
      "Rejected operations preserve every byte of the existing store"
    );
  }

  await ProxyCredentials.clear();
  Assert.ok(
    !(await IOUtils.exists(ProxyCredentials.path)),
    "Explicit unbounded removal can discard an unsupported store"
  );
  await ProxyCredentials.save(channel, authInfo);
  const restored = { ...authInfo, username: "", password: "" };
  Assert.ok(
    await ProxyCredentials.fill(channel, restored),
    "Rejected operations do not block subsequent credential operations"
  );
  Assert.equal(restored.username, authInfo.username);
  Assert.equal(restored.password, authInfo.password);
});
