/* Any copyright is dedicated to the Public Domain.
 * http://creativecommons.org/publicdomain/zero/1.0/ */

/**
 * Tests that dragging and dropping tabs into tabbrowser works as intended
 * after opening the Firefox View tab for RTL builds. There was an issue where
 * tabs from dragged links were not dropped in the correct tab indexes
 * for RTL builds because logic for RTL builds did not take into consideration
 * hidden tabs like the Firefox View tab. This test makes sure that this behavior does not reoccur.
 */
add_task(async function () {
  info("Setting browser to RTL locale");
  await BrowserTestUtils.enableRtlLocale();

  const draggedURL = "https://example.com/#test";
  let newTab = gBrowser.tabs[0];
  let testTab = await BrowserTestUtils.openNewForegroundTab(gBrowser, "about:blank");

  // Supply an explicit link payload, as in the tab strip's other drop tests.
  let linkSrcEl = document.createXULElement("label");
  linkSrcEl.setAttribute("value", "Draggable Link");
  linkSrcEl.setAttribute("draggable", "true");
  document.documentElement.appendChild(linkSrcEl);
  registerCleanupFunction(() => linkSrcEl.remove());

  let dropPromise = BrowserTestUtils.waitForEvent(
    gBrowser.tabContainer,
    "drop"
  );

  /**
   * There should be 2 tabs:
   * 1. new tab (auto-generated)
   * 2. test tab
   */
  is(gBrowser.visibleTabs.length, 2, "There should be 2 tabs");

  // Now open Firefox View tab
  info("Opening Firefox View tab");
  await openFirefoxViewTab(window);

  /**
   * There should be 2 visible tabs:
   * 1. new tab (auto-generated)
   * 2. test tab
   * Firefox View tab is hidden.
   */
  is(
    gBrowser.visibleTabs.length,
    2,
    "There should still be 2 visible tabs after opening Firefox View tab"
  );

  info("Switching to test tab");
  await BrowserTestUtils.switchTab(gBrowser, testTab);

  let waitForDraggedTabPromise = BrowserTestUtils.waitForNewTab(
    gBrowser,
    draggedURL
  );

  info("Dragging link between test tab and new tab");
  EventUtils.synthesizeDrop(
    linkSrcEl,
    testTab,
    [[{ type: "text/plain", data: draggedURL }]],
    "link",
    window,
    window,
    {
      clientX: testTab.getBoundingClientRect().right,
    }
  );

  linkSrcEl.remove();

  info("Waiting for drop event");
  await dropPromise;
  info("Waiting for dragged tab to be created");
  let draggedTab = await waitForDraggedTabPromise;

  /**
   * There should be 3 visible tabs:
   * 1. new tab (auto-generated)
   * 2. new tab from dragged link
   * 3. test tab
   *
   * In RTL build, it should appear in the following order:
   * <test tab> <link dragged tab> <new tab> | <FxView tab>
   */
  is(gBrowser.visibleTabs.length, 3, "There should be 3 tabs");
  is(
    gBrowser.visibleTabs.indexOf(newTab),
    0,
    "New tab should still be rightmost visible tab"
  );
  is(
    gBrowser.visibleTabs.indexOf(draggedTab),
    1,
    "Dragged link should positioned at new index"
  );
  is(
    gBrowser.visibleTabs.indexOf(testTab),
    2,
    "Test tab should be to the left of dragged tab"
  );
  BrowserTestUtils.removeTab(draggedTab);
  BrowserTestUtils.removeTab(testTab);
  BrowserTestUtils.removeTab(FirefoxViewHandler.tab);

  await BrowserTestUtils.disableRtlLocale();
});
