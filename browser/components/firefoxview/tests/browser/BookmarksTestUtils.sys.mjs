/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

import { TestUtils } from "resource://testing-common/TestUtils.sys.mjs";
import { PlacesUtils } from "resource://gre/modules/PlacesUtils.sys.mjs";
import { BrowserTestUtils } from "resource://testing-common/BrowserTestUtils.sys.mjs";

/**
 * Open the bookmarks section of Firefox View.
 *
 * @param {ChromeWindow} window
 * @returns {{ component: BookmarksTree; contentWindow: ChromeWindow; }}
 */
async function showBookmarks(window) {
  const view = await window.FirefoxViewHandler.getView("bookmarks");
  const component = await view.getTree();
  return { component, contentWindow: view.bookmarksWindow };
}

async function waitForBookmarksTree(window) {
  const view = await TestUtils.waitForCondition(() => {
    const tab = window.FirefoxViewHandler.tab;
    if (!tab || tab !== window.gBrowser.selectedTab) {
      return null;
    }
    const deck = tab.linkedBrowser.contentDocument?.querySelector("named-deck");
    return (
      deck?.selectedViewName === "bookmarks" &&
      deck.querySelector("view-bookmarks")
    );
  }, "Waiting for the active bookmarks management page");
  return view.getTree();
}

function getWindow(window) {
  return window.FirefoxViewHandler.tab?.linkedBrowser.contentDocument?.querySelector(
    "view-bookmarks"
  )?.bookmarksWindow;
}

function close(window) {
  if (window.FirefoxViewHandler.tab) {
    BrowserTestUtils.removeTab(window.FirefoxViewHandler.tab);
  }
}

/**
 * Opens a bookmarks folder and waits for its contents to render.
 *
 * @param {HTMLDetailsElement} folderDetails - The folder's details element.
 */
async function openFolder(folderDetails) {
  if (!folderDetails.open) {
    folderDetails.querySelector("summary").click();
    await BrowserTestUtils.waitForMutationCondition(
      folderDetails,
      { attributes: true },
      () => folderDetails.open
    );
  }
}

/**
 * Opens the Bookmarks Toolbar folder in the supplied list.
 *
 * @param {BookmarkList} tabList - The list containing the toolbar folder.
 * @returns {HTMLDetailsElement} The opened toolbar folder.
 */
async function openToolbarFolder(tabList) {
  const toolbarFolder = await findBookmarkItemByGuid(
    tabList,
    "folderEls",
    PlacesUtils.bookmarks.toolbarGuid
  );
  await openFolder(toolbarFolder);
  return toolbarFolder;
}

/**
 * Waits for a bookmark row or folder with a given GUID.
 *
 * @param {BookmarkList} list - The list to search.
 * @param {string} query - The node list from `BookmarkList.queries`.
 * @param {string} guid - The Places GUID to match.
 * @returns {HTMLDetailsElement | BookmarkRow} The matching rendered element.
 */
async function findBookmarkItemByGuid(list, query, guid) {
  return BrowserTestUtils.waitForMutationCondition(
    list.shadowRoot,
    { childList: true, subtree: true },
    () => [...list[query]].find(element => element.guid === guid)
  );
}

async function revealItem(component, guid) {
  const element = await component.showInFolder(guid);
  if (!element) {
    throw new Error(`The management page did not render bookmark ${guid}`);
  }
  return element;
}

export const BookmarksTestUtils = {
  showBookmarks,
  waitForBookmarksTree,
  revealItem,
  getWindow,
  close,
  openFolder,
  openToolbarFolder,
  findBookmarkItemByGuid,
};
