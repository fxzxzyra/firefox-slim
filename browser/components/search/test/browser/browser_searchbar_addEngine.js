/* Any copyright is dedicated to the Public Domain.
 * http://creativecommons.org/publicdomain/zero/1.0/ */

/*
 * Tests the Add Search Engine option in the search bar.
 */

"use strict";

const { PromptTestUtils } = ChromeUtils.importESModule(
  "resource://testing-common/PromptTestUtils.sys.mjs"
);

const rootDir = getRootDirectory(gTestPath);
const searchPopup = document.getElementById("PopupSearchAutoComplete");
let searchbar;

add_setup(async function () {
  searchbar = await gCUITestUtils.addSearchBar();

  registerCleanupFunction(async function () {
    gCUITestUtils.removeSearchBar();
    SearchService.restoreDefaultEngines();
  });
});

add_task(async function test_addEngine() {
  let tab = await BrowserTestUtils.openNewForegroundTab(
    gBrowser,
    rootDir + "opensearch.html"
  );

  let shownPromise = promiseEvent(searchPopup, "popupshown");
  let builtPromise = promiseEvent(searchPopup.oneOffButtons, "rebuild");
  EventUtils.synthesizeMouseAtCenter(
    searchbar.querySelector(".searchbar-search-button"),
    {}
  );
  await Promise.all([shownPromise, builtPromise]);

  let addEngineList = searchPopup.querySelectorAll(
    ".searchbar-engine-one-off-add-engine"
  );
  Assert.equal(addEngineList.length, 3, "All items are in addEngineList");
  let item = addEngineList[0];

  let enginePromise = SearchTestUtils.promiseEngine("Foo");
  builtPromise = promiseEvent(searchPopup.oneOffButtons, "rebuild");
  EventUtils.synthesizeMouseAtCenter(item, {});
  info("Waiting for engine to be installed.");
  let engine = await enginePromise;
  await builtPromise;

  let oneOffButton = searchPopup.oneOffButtons
    .getSelectableButtons(false)
    .find(b => b.engine?.id == engine.id);

  Assert.ok(oneOffButton, "The installed engine is available for searches");
  Assert.equal(
    oneOffButton.image,
    await engine.getIconURL(),
    "The button uses the installed engine's icon"
  );

  await SearchService.removeEngine(engine);
  BrowserTestUtils.removeTab(tab);
});

add_task(async function test_invalidEngine() {
  let tab = await BrowserTestUtils.openNewForegroundTab(
    gBrowser,
    rootDir + "opensearch.html"
  );
  let promise = promiseEvent(searchPopup, "popupshown");
  EventUtils.synthesizeMouseAtCenter(
    searchbar.querySelector(".searchbar-search-button"),
    {}
  );
  await promise;

  const engines = await SearchService.getVisibleEngines();
  const item = await TestUtils.waitForCondition(() =>
    searchPopup.querySelector(
      '.searchbar-engine-one-off-add-engine[uri$="/testEngine_404.xml"]'
    )
  );

  let promptPromise = PromptTestUtils.waitForPrompt(tab.linkedBrowser, {
    modalType: Ci.nsIPromptService.MODAL_TYPE_CONTENT,
    promptType: "alert",
  });

  EventUtils.synthesizeMouseAtCenter(item, {});

  let prompt = await promptPromise;

  await PromptTestUtils.handlePrompt(prompt);
  Assert.deepEqual(
    (await SearchService.getVisibleEngines()).map(engine => engine.id),
    engines.map(engine => engine.id),
    "A failed installation does not add the engine"
  );
  BrowserTestUtils.removeTab(tab);
});

add_task(async function test_onOnlyDefaultEngine() {
  info("Remove engines except default");
  const defaultEngine = SearchService.defaultEngine;
  const engines = await SearchService.getVisibleEngines();
  for (const engine of engines) {
    if (defaultEngine.name !== engine.name) {
      await SearchService.removeEngine(engine);
    }
  }

  info("Show popup");
  const tab = await BrowserTestUtils.openNewForegroundTab(
    gBrowser,
    rootDir + "opensearch.html"
  );
  const onShown = promiseEvent(searchPopup, "popupshown");
  EventUtils.synthesizeMouseAtCenter(
    searchbar.querySelector(".searchbar-search-button"),
    {}
  );
  await onShown;

  const addEngineList = searchPopup.querySelectorAll(
    ".searchbar-engine-one-off-add-engine"
  );
  Assert.equal(addEngineList.length, 3, "Add engines should be shown");

  BrowserTestUtils.removeTab(tab);
});
