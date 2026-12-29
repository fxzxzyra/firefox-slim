/* Any copyright is dedicated to the Public Domain.
   http://creativecommons.org/publicdomain/zero/1.0/ */

"use strict";

add_task(async function test_default_engine_name_cache() {
  await SpecialPowers.pushPrefEnv({
    set: [
      ["browser.search.separatePrivateDefault.featureGate", true],
      ["browser.search.separatePrivateDefault.enabled", true],
    ],
  });
  const originalOrder = (await SearchService.getEngines()).map(e => e.id);
  await SearchTestUtils.updateRemoteSettingsConfig([
    { identifier: "defaultEngine" },
    { identifier: "nonAsciiEngine", base: { name: "百度" } },
  ]);
  registerCleanupFunction(async () => {
    for (const [index, id] of originalOrder.entries()) {
      await SearchService.moveEngine(SearchService.getEngineById(id), index);
    }
  });

  await SearchTestUtils.installSearchExtension({ name: "extraEngine" });
  const extensionEngine = SearchService.getEngineByName("extraEngine");
  const configEngine = SearchService.getEngineByName("百度");
  const reason = SearchService.CHANGE_REASON.UNKNOWN;

  await SearchService.setDefault(configEngine, reason);
  await TestUtils.waitForCondition(
    () => UrlbarPrefs.get("placeholderName") == configEngine.name,
    "The regular window cache stores the configured engine's UTF-8 name"
  );
  await SearchService.setDefaultPrivate(extensionEngine, reason);
  await TestUtils.waitForCondition(
    () => !UrlbarPrefs.hasUserValue("placeholderName.private"),
    "An extension engine clears the private cache"
  );
  Assert.equal(UrlbarPrefs.get("placeholderName"), configEngine.name);

  await SearchService.setDefaultPrivate(configEngine, reason);
  await TestUtils.waitForCondition(
    () => UrlbarPrefs.get("placeholderName.private") == configEngine.name,
    "The private cache stores the configured engine's UTF-8 name"
  );
  await SearchService.setDefault(extensionEngine, reason);
  await TestUtils.waitForCondition(
    () => !UrlbarPrefs.hasUserValue("placeholderName"),
    "An extension engine clears the regular cache"
  );
  Assert.equal(UrlbarPrefs.get("placeholderName.private"), configEngine.name);
});
