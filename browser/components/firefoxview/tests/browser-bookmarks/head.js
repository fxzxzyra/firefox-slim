/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

const { BookmarksTestUtils } = ChromeUtils.importESModule(
  "resource://testing-common/BookmarksTestUtils.sys.mjs"
);
const BOOKMARKS_TEST_URL = "https://example.com/";

const originalBookmarkViewState = new Map(
  ["columns", "sort"].map(attribute => [
    attribute,
    Services.xulStore.getValue("about:firefoxview", "bookmarks", attribute),
  ])
);
for (const attribute of originalBookmarkViewState.keys()) {
  Services.xulStore.removeValue("about:firefoxview", "bookmarks", attribute);
}

registerCleanupFunction(() => {
  BookmarksTestUtils.close(window);
  Services.fog.testResetFOG();
  for (const [attribute, value] of originalBookmarkViewState) {
    if (value) {
      Services.xulStore.setValue(
        "about:firefoxview",
        "bookmarks",
        attribute,
        value
      );
    } else {
      Services.xulStore.removeValue(
        "about:firefoxview",
        "bookmarks",
        attribute
      );
    }
  }
  Services.obs.notifyObservers(
    null,
    "firefoxview-management-columns-changed",
    "bookmarks"
  );
});

async function openAndWaitForContextMenu(popup, button, onShown) {
  const menuShownPromise = BrowserTestUtils.waitForPopupEvent(popup, "shown");
  button.scrollIntoView();

  const eventDetails = { type: "contextmenu", button: 2 };
  EventUtils.synthesizeMouseAtCenter(
    button,
    eventDetails,
    // eslint-disable-next-line mozilla/use-documentGlobal
    button.ownerDocument.defaultView
  );
  await menuShownPromise;
  if (onShown) {
    await onShown();
  }
  return popup;
}

async function activateContextMenuItem(triggerEl, menuItemId, callback) {
  const tree = triggerEl.ownerDocument.querySelector("bookmarks-tree");
  const contextMenu = tree.topWindow.document.getElementById(
    tree.contextMenuId
  );
  const promiseHidden = BrowserTestUtils.waitForPopupEvent(
    contextMenu,
    "hidden"
  );
  await openAndWaitForContextMenu(contextMenu, triggerEl, async () => {
    const promiseCommand = BrowserTestUtils.waitForEvent(
      contextMenu,
      "command"
    );
    if (callback) {
      await callback(contextMenu);
    } else {
      contextMenu.activateItem(document.getElementById(menuItemId));
    }
    await promiseCommand;
  });
  await promiseHidden;
}

function isActiveElement(el) {
  return el.getRootNode().activeElement == el;
}

async function assertRowTooltip(row, expected, message) {
  await row.updateComplete;
  await row.ownerDocument.l10n.translateFragment(row.mainEl);
  Assert.ok(
    !row.mainEl.hasAttribute("data-l10n-id"),
    "Row link has no Fluent ID that could override its tooltip."
  );
  Assert.equal(row.mainEl.title, expected, message);
}

function cleanUpExtraTabs() {
  while (window.gBrowser.tabs.length > 1) {
    BrowserTestUtils.removeTab(window.gBrowser.tabs.at(-1));
  }
}

async function addBookmark({
  url = BOOKMARKS_TEST_URL,
  title = "Test Bookmark",
  parentGuid,
} = {}) {
  return PlacesUtils.bookmarks.insert({
    url,
    title,
    parentGuid: parentGuid ?? PlacesUtils.bookmarks.toolbarGuid,
  });
}

async function addFolder(title = "Test Folder", parentGuid) {
  return PlacesUtils.bookmarks.insert({
    type: PlacesUtils.bookmarks.TYPE_FOLDER,
    title,
    parentGuid: parentGuid ?? PlacesUtils.bookmarks.toolbarGuid,
  });
}

async function getBookmarkList(tabList, parentGuid) {
  const path = [];
  while (parentGuid !== PlacesUtils.bookmarks.rootGuid) {
    path.unshift(parentGuid);
    parentGuid = (await PlacesUtils.bookmarks.fetch(parentGuid)).parentGuid;
  }

  let list = tabList;
  for (const guid of path) {
    const folder = await BookmarksTestUtils.findBookmarkItemByGuid(
      list,
      "folderEls",
      guid
    );
    await BookmarksTestUtils.openFolder(folder);
    list = folder.querySelector("bookmark-list");
  }
  return list;
}

async function getBookmarkRow(tabList, bookmark) {
  const list = await getBookmarkList(tabList, bookmark.parentGuid);
  return BookmarksTestUtils.findBookmarkItemByGuid(
    list,
    "rowEls",
    bookmark.guid
  );
}

async function getBookmarkFolder(tabList, folder) {
  const list = await getBookmarkList(tabList, folder.parentGuid);
  return BookmarksTestUtils.findBookmarkItemByGuid(
    list,
    "folderEls",
    folder.guid
  );
}

async function expandToolbarFolder(tabList) {
  await BrowserTestUtils.waitForMutationCondition(
    tabList.shadowRoot,
    { childList: true, subtree: true },
    () => tabList.folderEls[0]
  );
  const toolbarFolder = [...tabList.folderEls].find(
    ({ guid }) => guid === PlacesUtils.bookmarks.toolbarGuid
  );
  Assert.ok(toolbarFolder, "Toolbar folder is rendered.");
  if (!toolbarFolder.open) {
    toolbarFolder.querySelector("summary").click();
    await BrowserTestUtils.waitForMutationCondition(
      toolbarFolder,
      { attributes: true },
      () => toolbarFolder.open
    );
  }
  return toolbarFolder.querySelector("bookmark-list");
}

async function focusWithKeyboard(element, keyCode, contentWindow) {
  await SimpleTest.promiseFocus(contentWindow);
  const focused = BrowserTestUtils.waitForEvent(
    element,
    "focus",
    contentWindow
  );
  EventUtils.synthesizeKey(keyCode, {}, contentWindow);
  await focused;
}

async function chooseBookmarkViewOrder(
  component,
  contentWindow,
  field,
  descending
) {
  const previous = component.bookmarks;
  const id =
    descending === undefined
      ? "bookmarks-sort-key"
      : "bookmarks-sort-direction";
  const select = component.shadowRoot.getElementById(id);
  let value = field;
  if (descending !== undefined) {
    value = descending ? "descending" : "ascending";
  }
  select.value = value;
  select.dispatchEvent(new contentWindow.Event("change", { bubbles: true }));
  await TestUtils.waitForCondition(
    () => component.bookmarks !== previous && component.sortKey === field
  );
  await component.updateComplete;
}
