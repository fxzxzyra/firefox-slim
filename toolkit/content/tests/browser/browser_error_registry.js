/* Any copyright is dedicated to the Public Domain.
   http://creativecommons.org/publicdomain/zero/1.0/ */

"use strict";

/**
 * Tests for the error registry foundation.
 * These tests verify that the error registry provides correct configurations
 * for network and certificate errors.
 */

const REGISTRY_URL = "chrome://global/content/errors/error-registry.mjs";
const LOOKUP_URL = "chrome://global/content/errors/error-lookup.mjs";
const CERT_ERRORS_URL = "chrome://global/content/errors/cert-errors.mjs";
const PKIX_ERRORS_URL = "chrome://global/content/errors/pkix-errors.mjs";
const SSL_ERRORS_URL = "chrome://global/content/errors/ssl-errors.mjs";
const NET_ERRORS_URL = "chrome://global/content/errors/net-errors.mjs";

add_task(async function test_unknown_error_returns_default() {
  const { getErrorConfig } = ChromeUtils.importESModule(REGISTRY_URL);

  const config = getErrorConfig("UNKNOWN_ERROR_12345");

  Assert.strictEqual(
    config,
    undefined,
    "Unknown error should return undefined"
  );
});

add_task(async function test_register_and_get_error() {
  const { registerError, getErrorConfig, _testOnlyClearRegistry } =
    ChromeUtils.importESModule(REGISTRY_URL);

  _testOnlyClearRegistry();

  const testConfig = {
    id: "TEST_ERROR_123",
    errorCode: "TEST_ERROR_123",
    category: "cert",
    pageTitleL10nId: "test-page-title",
    bodyTitleL10nId: "test-body-title",
    buttons: {
      showTryAgain: false,
      showGoBack: true,
    },
    hasNoUserFix: true,
  };

  registerError(testConfig);

  const retrieved = getErrorConfig("TEST_ERROR_123");
  Assert.equal(retrieved.errorCode, "TEST_ERROR_123");
  Assert.equal(retrieved.category, "cert");
  Assert.equal(retrieved.pageTitleL10nId, "test-page-title");
  Assert.equal(retrieved.hasNoUserFix, true);

  _testOnlyClearRegistry();
});

add_task(async function test_is_error_supported() {
  const { registerError, isErrorSupported, _testOnlyClearRegistry } =
    ChromeUtils.importESModule(REGISTRY_URL);

  _testOnlyClearRegistry();

  Assert.ok(
    !isErrorSupported("TEST_ERROR_456"),
    "Unregistered error should not be supported"
  );

  registerError({
    id: "TEST_ERROR_456",
    errorCode: "TEST_ERROR_456",
    category: "net",
    pageTitleL10nId: "test-title",
    bodyTitleL10nId: "test-body",
    buttons: {},
  });

  Assert.ok(
    isErrorSupported("TEST_ERROR_456"),
    "Registered error should be supported"
  );

  _testOnlyClearRegistry();
});

add_task(async function test_resolve_l10n_args() {
  const { resolveL10nArgs } = ChromeUtils.importESModule(LOOKUP_URL);

  const config = {
    dataL10nId: "test-l10n-id",
    dataL10nArgs: { hostname: null, otherArg: "static" },
  };

  const context = { hostname: "example.com" };
  const resolved = resolveL10nArgs(config, context);

  Assert.equal(resolved.dataL10nId, "test-l10n-id");
  Assert.equal(resolved.dataL10nArgs.hostname, "example.com");
  Assert.equal(resolved.dataL10nArgs.otherArg, "static");
});

add_task(async function test_resolve_l10n_args_null_input() {
  const { resolveL10nArgs } = ChromeUtils.importESModule(LOOKUP_URL);

  const resolved = resolveL10nArgs(null, { hostname: "example.com" });
  Assert.equal(resolved, null, "Null config should return null");
});

add_task(async function test_get_resolved_error_config() {
  const { registerError, _testOnlyClearRegistry } =
    ChromeUtils.importESModule(REGISTRY_URL);
  const { getResolvedErrorConfig } = ChromeUtils.importESModule(LOOKUP_URL);

  _testOnlyClearRegistry();

  registerError({
    id: "RESOLVE_TEST_ERROR",
    errorCode: "RESOLVE_TEST_ERROR",
    category: "cert",
    pageTitleL10nId: "test-title",
    bodyTitleL10nId: "test-body",
    introContent: {
      dataL10nId: "test-intro",
      dataL10nArgs: { hostname: null },
    },
    buttons: {},
    hasNoUserFix: false,
  });

  const context = { hostname: "test.example.com" };
  const resolved = getResolvedErrorConfig("RESOLVE_TEST_ERROR", context);

  Assert.equal(resolved.errorCode, "RESOLVE_TEST_ERROR");
  Assert.equal(resolved.introContent.dataL10nArgs.hostname, "test.example.com");

  _testOnlyClearRegistry();
});

add_task(async function test_get_errors_by_category() {
  const { registerErrors, getErrorsByCategory, _testOnlyClearRegistry } =
    ChromeUtils.importESModule(REGISTRY_URL);

  _testOnlyClearRegistry();

  registerErrors([
    {
      id: "CERT_ERROR_1",
      errorCode: "CERT_ERROR_1",
      category: "cert",
      pageTitleL10nId: "t1",
      bodyTitleL10nId: "b1",
      buttons: {},
    },
    {
      id: "CERT_ERROR_2",
      errorCode: "CERT_ERROR_2",
      category: "cert",
      pageTitleL10nId: "t2",
      bodyTitleL10nId: "b2",
      buttons: {},
    },
    {
      id: "NET_ERROR_1",
      errorCode: "NET_ERROR_1",
      category: "net",
      pageTitleL10nId: "t3",
      bodyTitleL10nId: "b3",
      buttons: {},
    },
  ]);

  const certErrors = getErrorsByCategory("cert");
  const netErrors = getErrorsByCategory("net");

  Assert.equal(certErrors.length, 2, "Should have 2 cert errors");
  Assert.equal(netErrors.length, 1, "Should have 1 net error");

  _testOnlyClearRegistry();
});

add_task(async function test_register_error_throws_without_id() {
  const { registerError } = ChromeUtils.importESModule(REGISTRY_URL);

  Assert.throws(
    () => registerError({}),
    /Error configuration must have an id/,
    "registerError should throw when config has no id"
  );
});

add_task(async function test_registered_config_is_frozen() {
  const { registerError, getErrorConfig, _testOnlyClearRegistry } =
    ChromeUtils.importESModule(REGISTRY_URL);

  _testOnlyClearRegistry();

  registerError({
    id: "FROZEN_TEST_ERROR",
    errorCode: "FROZEN_TEST_ERROR",
    category: "cert",
    pageTitleL10nId: "test-title",
    bodyTitleL10nId: "test-body",
    buttons: {},
  });

  const config = getErrorConfig("FROZEN_TEST_ERROR");
  Assert.ok(Object.isFrozen(config), "Registered config should be frozen");

  _testOnlyClearRegistry();
});

add_task(async function test_duplicate_registration_throws() {
  const { registerError, _testOnlyClearRegistry } =
    ChromeUtils.importESModule(REGISTRY_URL);

  _testOnlyClearRegistry();

  registerError({
    id: "DUP_TEST_ERROR",
    errorCode: "DUP_TEST_ERROR",
    category: "cert",
    pageTitleL10nId: "test-title",
    bodyTitleL10nId: "test-body",
    buttons: {},
  });

  Assert.throws(
    () =>
      registerError({
        id: "DUP_TEST_ERROR",
        errorCode: "DUP_TEST_ERROR",
        category: "net",
        pageTitleL10nId: "test-title-2",
        bodyTitleL10nId: "test-body-2",
        buttons: {},
      }),
    /Duplicate error registration/,
    "registerError should throw when a duplicate id is registered"
  );

  _testOnlyClearRegistry();
});

add_task(async function test_initialize_registry_count() {
  const { initializeRegistry, getErrorCount, _testOnlyClearRegistry } =
    ChromeUtils.importESModule(REGISTRY_URL);
  const { CERT_ERRORS } = ChromeUtils.importESModule(CERT_ERRORS_URL);
  const { PKIX_ERRORS } = ChromeUtils.importESModule(PKIX_ERRORS_URL);
  const { SSL_ERRORS } = ChromeUtils.importESModule(SSL_ERRORS_URL);
  const { NET_ERRORS } = ChromeUtils.importESModule(NET_ERRORS_URL);

  _testOnlyClearRegistry();
  initializeRegistry();

  const expectedCount =
    CERT_ERRORS.length +
    PKIX_ERRORS.length +
    SSL_ERRORS.length +
    NET_ERRORS.length;
  Assert.equal(
    getErrorCount(),
    expectedCount,
    "initializeRegistry should register all errors from all sources"
  );

  _testOnlyClearRegistry();
});

add_task(async function test_resolve_l10n_args_resolution() {
  const { resolveL10nArgs } = ChromeUtils.importESModule(LOOKUP_URL);

  const config = {
    dataL10nId: "x",
    dataL10nArgs: { hostname: "" },
  };
  const resolved = resolveL10nArgs(config, { hostname: "example.com" });
  Assert.equal(
    resolved.dataL10nArgs.hostname,
    "example.com",
    "Empty string should be replaced with runtime value"
  );
});

add_task(async function test_dataL10nId_configured_as_function() {
  const { resolveL10nArgs } = ChromeUtils.importESModule(LOOKUP_URL);

  const fn = ctx => (ctx.cssClass === "badStsCert" ? "sts-id" : "normal-id");
  const config = { dataL10nId: fn, dataL10nArgs: {} };

  const resolved1 = resolveL10nArgs(config, { cssClass: "badStsCert" });
  Assert.equal(
    resolved1.dataL10nId,
    "sts-id",
    "Function dataL10nId should resolve with badStsCert context"
  );

  const resolved2 = resolveL10nArgs(config, { cssClass: "other" });
  Assert.equal(
    resolved2.dataL10nId,
    "normal-id",
    "Function dataL10nId should resolve with non-badStsCert context"
  );
});

add_task(async function test_dataL10nArgs_param_as_function() {
  const { resolveL10nArgs } = ChromeUtils.importESModule(LOOKUP_URL);

  const config = {
    dataL10nId: "x",
    dataL10nArgs: { date: ctx => ctx.errorInfo.validNotAfter },
  };
  const resolved = resolveL10nArgs(config, {
    errorInfo: { validNotAfter: 12345 },
  });
  Assert.equal(
    resolved.dataL10nArgs.date,
    12345,
    "Configured function in l10n args should be replaced with its return value"
  );
});

add_task(async function test_resolve_many_l10n_args() {
  const { resolveManyL10nArgs } = ChromeUtils.importESModule(LOOKUP_URL);

  const configs = [
    { dataL10nId: "a", dataL10nArgs: { hostname: null } },
    { dataL10nId: "b", dataL10nArgs: { hostname: null } },
  ];
  for (const hostname of ["first.example", "second.example"]) {
    const resolved = resolveManyL10nArgs(configs, { hostname });
    Assert.deepEqual(
      resolved.map(item => item.dataL10nArgs.hostname),
      [hostname, hostname]
    );
  }

  const nullResult = resolveManyL10nArgs(null, { hostname: "example.com" });
  Assert.strictEqual(nullResult, null, "Null input should return null");
});

add_task(async function test_resolve_advanced_config() {
  const { registerError, getErrorConfig, _testOnlyClearRegistry } =
    ChromeUtils.importESModule(REGISTRY_URL);
  const { resolveAdvancedConfig } = ChromeUtils.importESModule(LOOKUP_URL);

  _testOnlyClearRegistry();

  registerError({
    id: "ADV_TEST_ERROR",
    errorCode: "ADV_TEST_ERROR",
    category: "cert",
    pageTitleL10nId: "test-title",
    bodyTitleL10nId: "test-body",
    buttons: {},
    advanced: {
      whyDangerous: { dataL10nId: "x", dataL10nArgs: { hostname: null } },
      whatCanYouDo: { dataL10nId: "y", dataL10nArgs: { hostname: null } },
      learnMore: { dataL10nId: "z", dataL10nArgs: { hostname: null } },
    },
  });

  const config = getErrorConfig("ADV_TEST_ERROR");
  const resolved = resolveAdvancedConfig(config.advanced, {
    hostname: "example.com",
  });

  Assert.equal(
    resolved.whyDangerous.dataL10nArgs.hostname,
    "example.com",
    "whyDangerous hostname should be resolved"
  );
  Assert.equal(
    resolved.whatCanYouDo.dataL10nArgs.hostname,
    "example.com",
    "whatCanYouDo hostname should be resolved"
  );
  Assert.equal(
    resolved.learnMore.dataL10nArgs.hostname,
    "example.com",
    "learnMore hostname should be resolved"
  );

  _testOnlyClearRegistry();
});

add_task(async function test_resolve_advanced_config_null() {
  const { resolveAdvancedConfig } = ChromeUtils.importESModule(LOOKUP_URL);

  const result = resolveAdvancedConfig(null, {});
  Assert.strictEqual(result, null, "Null advancedConfig should return null");
});

add_task(async function test_ssl_error_rx_record_too_long_registered() {
  const { initializeRegistry, getErrorConfig, _testOnlyClearRegistry } =
    ChromeUtils.importESModule(REGISTRY_URL);

  _testOnlyClearRegistry();
  initializeRegistry();

  const config = getErrorConfig("SSL_ERROR_RX_RECORD_TOO_LONG");
  Assert.ok(config, "SSL_ERROR_RX_RECORD_TOO_LONG should be registered");
  Assert.equal(config.category, "cert", "Should be in the cert category");
  Assert.equal(
    config.bodyTitleL10nId,
    "nssFailure2-title",
    "Should have the nssFailure2 title for consistency with other SSL errors"
  );
  Assert.ok(
    Array.isArray(config.introContent),
    "introContent should be an array"
  );
  Assert.equal(
    config.introContent[0].dataL10nId,
    "cert-error-ssl-connection-error",
    "First intro content should be the SSL connection error message"
  );
  Assert.equal(
    config.introContent[1].dataL10nId,
    "ssl-error-rx-record-too-long",
    "Second intro content should be the specific error message"
  );
  Assert.ok(config.buttons.showTryAgain, "Should show try again button");
  Assert.ok(config.buttons.showAdvanced, "Should show advanced section");
  Assert.equal(config.hasNoUserFix, true, "Should have no user fix");

  _testOnlyClearRegistry();
});

add_task(async function test_denied_port_access_intro_content() {
  const { initializeRegistry, getErrorConfig, _testOnlyClearRegistry } =
    ChromeUtils.importESModule(REGISTRY_URL);

  _testOnlyClearRegistry();
  initializeRegistry();

  const config = getErrorConfig("deniedPortAccess");
  Assert.ok(config, "deniedPortAccess should be registered");
  Assert.equal(
    config.introContent.dataL10nId,
    "fp-neterror-denied-port-access",
    "Should use the denied port access l10n id, not the offline intro"
  );
  Assert.strictEqual(
    config.introContent.dataL10nArgs,
    undefined,
    "Should not have l10n args (no hostname needed)"
  );

  _testOnlyClearRegistry();
});

add_task(async function test_clock_skew_errors_have_checkClockSkew() {
  const { initializeRegistry, getErrorConfig, _testOnlyClearRegistry } =
    ChromeUtils.importESModule(REGISTRY_URL);

  _testOnlyClearRegistry();
  initializeRegistry();

  const clockSkewErrorIds = [
    "SEC_ERROR_EXPIRED_CERTIFICATE",
    "SEC_ERROR_EXPIRED_ISSUER_CERTIFICATE",
    "MOZILLA_PKIX_ERROR_NOT_YET_VALID_CERTIFICATE",
    "MOZILLA_PKIX_ERROR_NOT_YET_VALID_ISSUER_CERTIFICATE",
  ];

  for (const id of clockSkewErrorIds) {
    const config = getErrorConfig(id);
    Assert.ok(config, `${id} should be registered`);
    Assert.equal(
      config.checkClockSkew,
      true,
      `${id} should have checkClockSkew: true`
    );
  }

  _testOnlyClearRegistry();
});

add_task(function test_network_error_fallbacks() {
  const { initializeRegistry, _testOnlyClearRegistry } =
    ChromeUtils.importESModule(REGISTRY_URL);
  const { getResolvedErrorConfig, resolveErrorID } =
    ChromeUtils.importESModule(LOOKUP_URL);

  _testOnlyClearRegistry();
  initializeRegistry();
  try {
    for (const [gErrorCode, expected, retry] of [
      ["nssFailure2", "nssFailure2", false],
      ["dnsNotFound", "dnsNotFound", true],
      ["clientSocketMisconfiguration", "clientSocketMisconfiguration", false],
      ["isprinting", "isprinting", false],
      ["unknownNetworkError", "generic", true],
    ]) {
      const id = resolveErrorID({
        errorCodeString: "SSL_ERROR_RX_CERTIFICATE_REQUIRED_ALERT",
        gErrorCode,
        noConnectivity: false,
      });
      Assert.equal(id, expected, gErrorCode);
      const { buttons } = getResolvedErrorConfig(id, {
        hostname: "example.org",
      });
      Assert.equal(buttons.showTryAgain, retry, gErrorCode);
    }
  } finally {
    _testOnlyClearRegistry();
  }
});

add_task(function test_dns_error_resolution() {
  const { initializeRegistry, _testOnlyClearRegistry } =
    ChromeUtils.importESModule(REGISTRY_URL);
  const { getResolvedErrorConfig, resolveErrorID } =
    ChromeUtils.importESModule(LOOKUP_URL);

  _testOnlyClearRegistry();
  initializeRegistry();
  try {
    const gErrorCode = "dnsNotFound";
    for (const [noConnectivity, hostname, expected] of [
      [false, "first.example", gErrorCode],
      [true, "second.example", "NS_ERROR_OFFLINE"],
    ]) {
      const id = resolveErrorID({ gErrorCode, noConnectivity });
      Assert.equal(id, expected);
      const config = getResolvedErrorConfig(id, { hostname });
      Assert.equal(config.introContent.dataL10nArgs.hostname, hostname);
      Assert.ok(config.buttons.showTryAgain);
      if (!noConnectivity) {
        Assert.ok(config.customNetError.whatCanYouDoItems.length);
      }
    }
  } finally {
    _testOnlyClearRegistry();
  }
});

add_task(async function test_sec_error_ca_cert_invalid_registered() {
  const { initializeRegistry, getErrorConfig, _testOnlyClearRegistry } =
    ChromeUtils.importESModule(REGISTRY_URL);

  _testOnlyClearRegistry();
  initializeRegistry();

  const config = getErrorConfig("SEC_ERROR_CA_CERT_INVALID");
  Assert.ok(config, "SEC_ERROR_CA_CERT_INVALID should be registered");
  Assert.equal(config.category, "cert", "Should be in the cert category");
  Assert.ok(config.buttons.showAdvanced, "Should show the advanced section");
  Assert.equal(config.hasNoUserFix, false, "Should have a user fix");
  Assert.ok(config.advanced.whyDangerous);
  Assert.ok(config.advanced.whatCanYouDo);

  _testOnlyClearRegistry();
});

add_task(async function test_connection_failure_loopback_hints() {
  const { getResolvedErrorConfig } = ChromeUtils.importESModule(LOOKUP_URL);
  const { initializeRegistry } = ChromeUtils.importESModule(
    "chrome://global/content/errors/error-registry.mjs"
  );
  initializeRegistry();

  const literal = getResolvedErrorConfig("connectionFailure", {
    loopback: { port: "5000", isIPLiteral: true },
  });
  Assert.equal(
    literal.customNetError.whatCanYouDoItems[0].args.port,
    "5000",
    "Card items should include the port"
  );
  Assert.equal(
    literal.customNetError.whatCanYouDoItems.length,
    3,
    "Card items for an IP literal should include the address hint"
  );

  const named = getResolvedErrorConfig("connectionFailure", {
    loopback: { port: "3000", isIPLiteral: false },
  });
  Assert.equal(
    named.customNetError.whatCanYouDoItems.length,
    2,
    "Card items for a loopback name should not include the address hint"
  );

  const regular = getResolvedErrorConfig("connectionFailure", {
    loopback: null,
  });
  const interrupted = getResolvedErrorConfig("netInterrupt", {});
  Assert.deepEqual(
    regular.customNetError.whatCanYouDoItems,
    interrupted.customNetError.whatCanYouDoItems,
    "Non-loopback refusal should keep the generic connection hints"
  );
});

add_task(async function test_proxy_error_resolution() {
  const { initializeRegistry, getErrorConfig, _testOnlyClearRegistry } =
    ChromeUtils.importESModule(REGISTRY_URL);
  const { resolveErrorID } = ChromeUtils.importESModule(LOOKUP_URL);

  _testOnlyClearRegistry();
  initializeRegistry();
  try {
    for (const gErrorCode of ["proxyConnectFailure", "proxyResolveFailure"]) {
      const id = resolveErrorID({ gErrorCode, noConnectivity: false });
      Assert.equal(
        id,
        gErrorCode,
        "Proxy failures retain their specific recovery path"
      );
      Assert.ok(
        getErrorConfig(id).buttons.showTryAgain,
        "Proxy failures support retry"
      );
      Assert.equal(
        resolveErrorID({ gErrorCode, noConnectivity: true }),
        "NS_ERROR_OFFLINE",
        "Missing connectivity takes priority over proxy failures"
      );
    }
  } finally {
    _testOnlyClearRegistry();
  }
});
