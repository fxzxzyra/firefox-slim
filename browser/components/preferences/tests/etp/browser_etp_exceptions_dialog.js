/* Any copyright is dedicated to the Public Domain.
 * http://creativecommons.org/publicdomain/zero/1.0/ */

"use strict";

ChromeUtils.defineESModuleGetters(this, {
  ContentBlockingAllowList:
    "resource://gre/modules/ContentBlockingAllowList.sys.mjs",
  UrlbarTestUtils: "resource://testing-common/UrlbarTestUtils.sys.mjs",
});

const PERMISSIONS_URL =
  "chrome://browser/content/preferences/dialogs/permissions.xhtml";

const TRACKING_URL = "https://example.com";

async function openETPExceptionsDialog(doc) {
  const exceptionsButton = getControl(doc, "etpManageExceptionsButton");
  const dialogPromise = promiseLoadSubDialog(PERMISSIONS_URL);
  exceptionsButton.click();
  const dialog = await dialogPromise;
  await dialog.document.mozSubdialogReady;
  return dialog;
}

async function saveETPPermissions(dialog) {
  const closed = BrowserTestUtils.waitForEvent(dialog, "unload");
  dialog.document.querySelector("dialog").getButton("accept").click();
  await closed;
}

async function addETPPermission(doc) {
  let dialog = await openETPExceptionsDialog(doc);
  let url = dialog.document.getElementById("url");
  let buttonDisableETP = dialog.document.getElementById("btnDisableETP");
  let permissionsBox = dialog.document.getElementById("permissionsBox");
  let currentPermissions = permissionsBox.itemCount;

  url.value = TRACKING_URL;
  url.dispatchEvent(new Event("input", { bubbles: true }));
  await buttonDisableETP.updateComplete;
  is(
    buttonDisableETP.disabled,
    false,
    "Disable ETP button is selectable after url is entered"
  );
  buttonDisableETP.click();

  // Website is listed
  is(
    permissionsBox.itemCount,
    currentPermissions + 1,
    "Website added in url should be in the list"
  );
  await saveETPPermissions(dialog);
}

async function removeETPPermission(doc) {
  let dialog = await openETPExceptionsDialog(doc);
  let permissionsBox = dialog.document.getElementById("permissionsBox");
  let elements = permissionsBox.getElementsByAttribute("origin", TRACKING_URL);
  // Website is listed
  ok(permissionsBox.itemCount, "List is not empty");
  permissionsBox.selectItem(elements[0]);
  let removePermissionButton =
    dialog.document.getElementById("removePermission");
  await removePermissionButton.updateComplete;
  is(
    removePermissionButton.disabled,
    false,
    "The button should be clickable to remove selected item"
  );
  removePermissionButton.click();

  await saveETPPermissions(dialog);
}

async function checkException(expected) {
  await BrowserTestUtils.withNewTab(TRACKING_URL, async browser => {
    Assert.equal(ContentBlockingAllowList.includes(browser), expected);
    await UrlbarTestUtils.openTrustPanel(window);
    try {
      const toggle = document.getElementById("trustpanel-toggle");
      Assert.ok(!toggle.disabled, "The site supports tracking protection");
      Assert.equal(
        toggle.pressed,
        !expected,
        "Protection reflects the saved exception"
      );
    } finally {
      await UrlbarTestUtils.closeTrustPanel(window);
    }
  });
}

add_task(async function ETPPermissionSyncedFromPrivacyPane() {
  const { doc, tab } = await openEtpPage();
  try {
    await addETPPermission(doc);
    try {
      await checkException(true);
    } finally {
      await removeETPPermission(doc);
    }
    await checkException(false);
  } finally {
    await BrowserTestUtils.removeTab(tab);
  }
});
