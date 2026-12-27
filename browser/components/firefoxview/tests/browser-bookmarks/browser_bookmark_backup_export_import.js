/* Any copyright is dedicated to the Public Domain.
 * http://creativecommons.org/publicdomain/zero/1.0/ */

"use strict";

const { PlacesBackups } = ChromeUtils.importESModule(
  "resource://gre/modules/PlacesBackups.sys.mjs"
);
const { BookmarkJSONUtils } = ChromeUtils.importESModule(
  "resource://gre/modules/BookmarkJSONUtils.sys.mjs"
);
const { sinon } = ChromeUtils.importESModule(
  "resource://testing-common/Sinon.sys.mjs"
);

const PLACES = [
  { guid: PlacesUtils.bookmarks.menuGuid, prefix: "In Menu", total: 5 },
  { guid: PlacesUtils.bookmarks.toolbarGuid, prefix: "In Toolbar", total: 7 },
  { guid: PlacesUtils.bookmarks.unfiledGuid, prefix: "In Other", total: 8 },
];
let picker, directory, selectedFile, fileMenu;

async function generateTestBookmarks() {
  await PlacesUtils.bookmarks.eraseEverything();
  for (const place of PLACES) {
    await PlacesUtils.bookmarks.insertTree({
      guid: place.guid,
      children: Array.from({ length: place.total }, (_, index) => ({
        url: `https://example.com/${index + 1}`,
        title: `${place.prefix} Bookmark: ${index + 1}`,
      })),
    });
  }
}

async function validateImportedBookmarks() {
  for (const place of PLACES) {
    const tree = await PlacesUtils.promiseBookmarksTree(place.guid);
    Assert.equal(
      tree.children.length,
      place.total,
      "All bookmarks were restored"
    );
    for (const [index, bookmark] of tree.children.entries()) {
      Assert.equal(
        bookmark.type,
        PlacesUtils.TYPE_X_MOZ_PLACE,
        "Bookmark type survives"
      );
      Assert.equal(
        bookmark.title,
        `${place.prefix} Bookmark: ${index + 1}`,
        "Title and order survive"
      );
      Assert.equal(
        bookmark.uri,
        `https://example.com/${index + 1}`,
        "URL survives"
      );
    }
  }
}

function selectFile(name) {
  selectedFile = directory.clone();
  selectedFile.append(name);
  picker.returnValue = Ci.nsIFilePicker.returnOK;
  return selectedFile;
}

async function showFileMenu() {
  await fileMenu.updateComplete;
  const panel = fileMenu.shadowRoot.getElementById("bookmarks-file-menu");
  const shown = BrowserTestUtils.waitForEvent(panel, "shown");
  fileMenu.shadowRoot.querySelector("moz-button").click();
  await shown;
  return panel;
}

async function activateFileItem(id, restore = false) {
  let panel = await showFileMenu();
  if (restore) {
    const item = panel.querySelector("[submenu]");
    const shown = BrowserTestUtils.waitForEvent(item.submenuPanel, "shown");
    item.click();
    await shown;
    panel = item.submenuPanel;
  }
  const hidden = BrowserTestUtils.waitForEvent(panel, "hidden");
  panel.querySelector(id).click();
  await hidden;
  await TestUtils.waitForCondition(
    () => !fileMenu.busy,
    "File operation finished"
  );
}

add_setup(async function () {
  directory = Services.dirsvc.get("TmpD", Ci.nsIFile);
  directory.append("firefoxview-bookmarks-files");
  directory.createUnique(Ci.nsIFile.DIRECTORY_TYPE, 0o700);
  picker = SpecialPowers.MockFilePicker;
  picker.init(window);
  picker.showCallback = () => picker.setFiles([selectedFile]);
  registerCleanupFunction(async () => {
    sinon.restore();
    picker.cleanup();
    BookmarksTestUtils.close(window);
    await PlacesUtils.bookmarks.eraseEverything();
    directory.remove(true);
  });
  const { component } = await BookmarksTestUtils.showBookmarks(window);
  fileMenu = component.shadowRoot.querySelector("bookmarks-file-menu");
  await fileMenu.updateComplete;
});

add_task(async function test_keyboard_menu() {
  const button = fileMenu.shadowRoot.querySelector("moz-button");
  const panel = fileMenu.shadowRoot.getElementById("bookmarks-file-menu");
  await button.updateComplete;
  button.focus();
  const shown = BrowserTestUtils.waitForEvent(panel, "shown");
  EventUtils.synthesizeKey(" ", {}, fileMenu.documentGlobal);
  await shown;
  Assert.equal(
    fileMenu.shadowRoot.activeElement,
    panel.querySelector("panel-item"),
    "Keyboard opening focuses the first command"
  );
  const hidden = BrowserTestUtils.waitForEvent(panel, "hidden");
  EventUtils.synthesizeKey("KEY_Escape", {}, fileMenu.documentGlobal);
  await hidden;
  Assert.equal(
    fileMenu.shadowRoot.activeElement,
    button,
    "Escape returns focus to the menu button"
  );
});

add_task(async function test_export_json() {
  await generateTestBookmarks();
  const file = selectFile("bookmarks-backup.json");
  await activateFileItem("#backup-bookmarks");
  Assert.ok(file.exists(), "JSON backup was written from Firefox View");
});

add_task(async function test_import_json() {
  await PlacesUtils.bookmarks.eraseEverything();
  selectFile("bookmarks-backup.json");
  const dialog = BrowserTestUtils.promiseAlertDialogOpen("accept");
  await Promise.all([
    activateFileItem("#restore-bookmarks-file", true),
    dialog,
  ]);
  await validateImportedBookmarks();
});

add_task(
  async function test_restore_refusal_and_picker_cancel_preserve_bookmarks() {
    const marker = await addBookmark({ url: "https://example.com/keep-me" });
    selectFile("bookmarks-backup.json");
    const before = await PlacesUtils.promiseBookmarksTree();
    const originalFile = await IOUtils.readUTF8(selectedFile.path);
    const dialog = BrowserTestUtils.promiseAlertDialogOpen("cancel");
    await Promise.all([
      activateFileItem("#restore-bookmarks-file", true),
      dialog,
    ]);
    Assert.ok(
      await PlacesUtils.bookmarks.fetch(marker.guid),
      "Refusing replacement preserves bookmarks"
    );
    picker.returnValue = Ci.nsIFilePicker.returnCancel;
    for (const [id, restore] of [
      ["#restore-bookmarks-file", true],
      ["#backup-bookmarks", false],
      ["#import-bookmarks", false],
      ["#export-bookmarks", false],
    ]) {
      await activateFileItem(id, restore);
    }
    Assert.ok(
      await PlacesUtils.bookmarks.fetch(marker.guid),
      "Canceling pickers preserves bookmarks"
    );
    Assert.deepEqual(
      await PlacesUtils.promiseBookmarksTree(),
      before,
      "Refusal and cancellation preserve the complete bookmark tree"
    );
    Assert.equal(
      await IOUtils.readUTF8(selectedFile.path),
      originalFile,
      "Canceled saves do not overwrite the backup"
    );
  }
);

add_task(async function test_html_roundtrip() {
  await generateTestBookmarks();
  const file = selectFile("bookmarks.html");
  await activateFileItem("#export-bookmarks");
  Assert.ok(file.exists(), "HTML export was written");
  await PlacesUtils.bookmarks.eraseEverything();
  const marker = await addBookmark({ url: "https://example.com/existing" });
  await activateFileItem("#import-bookmarks");
  Assert.ok(
    await PlacesUtils.bookmarks.fetch(marker.guid),
    "HTML import adds to existing bookmarks"
  );
  await PlacesUtils.bookmarks.remove(marker.guid);
  const tree = await PlacesUtils.promiseBookmarksTree(
    PlacesUtils.bookmarks.menuGuid
  );
  const imported = [];
  const visit = node => {
    if (node.uri) {
      imported.push({ title: node.title, url: node.uri });
    }
    node.children?.forEach(visit);
  };
  visit(tree);
  const expected = PLACES.flatMap(place =>
    Array.from({ length: place.total }, (_, index) => ({
      title: `${place.prefix} Bookmark: ${index + 1}`,
      url: `https://example.com/${index + 1}`,
    }))
  );
  const byTitle = (a, b) => a.title.localeCompare(b.title);
  Assert.deepEqual(
    imported.sort(byTitle),
    expected.sort(byTitle),
    "HTML import retains every bookmark in the menu import folder"
  );
});

add_task(async function test_compressed_backup_menu() {
  await generateTestBookmarks();
  const file = selectFile("bookmarks-2026-12-27.jsonlz4");
  await BookmarkJSONUtils.exportToFile(file.path, { compress: true });
  const stub = sinon
    .stub(PlacesBackups, "getBackupFiles")
    .resolves([file.path]);
  try {
    await PlacesUtils.bookmarks.eraseEverything();
    const panel = await showFileMenu();
    await TestUtils.waitForCondition(
      () =>
        fileMenu.backups.length === 1 && fileMenu.backups[0].path === file.path,
      "Saved backup is available"
    );
    await fileMenu.updateComplete;
    const item = panel.querySelector("[submenu]");
    const submenu = item.submenuPanel;
    const shown = BrowserTestUtils.waitForEvent(submenu, "shown");
    item.click();
    await shown;
    const dialog = BrowserTestUtils.promiseAlertDialogOpen("accept");
    const hidden = BrowserTestUtils.waitForEvent(submenu, "hidden");
    submenu.querySelector("panel-item").click();
    await Promise.all([hidden, dialog]);
    await TestUtils.waitForCondition(
      () => !fileMenu.busy,
      "Compressed backup restored"
    );
    await validateImportedBookmarks();
  } finally {
    stub.restore();
  }
});

add_task(async function test_invalid_backup_preserves_bookmarks() {
  const marker = await addBookmark({
    url: "https://example.com/invalid-backup",
  });
  const file = selectFile("invalid.json");
  await IOUtils.writeUTF8(file.path, "{invalid");
  const confirm = BrowserTestUtils.promiseAlertDialogOpen("accept");
  const operation = activateFileItem("#restore-bookmarks-file", true);
  await confirm;
  const error = BrowserTestUtils.promiseAlertDialogOpen("accept");
  await Promise.all([operation, error]);
  Assert.ok(
    await PlacesUtils.bookmarks.fetch(marker.guid),
    "Invalid backup does not replace bookmarks"
  );
});

add_task(async function test_import_policy() {
  const { MigrationUtils } = ChromeUtils.importESModule(
    "moz-src:///browser/components/migration/MigrationUtils.sys.mjs"
  );
  const policy = sinon.stub(Services.policies, "isAllowed");
  policy.callThrough();
  policy.withArgs("profileImport").returns(false);
  const wizard = sinon.stub(MigrationUtils, "showMigrationWizard");
  try {
    fileMenu.requestUpdate();
    await fileMenu.updateComplete;
    const item = fileMenu.shadowRoot.getElementById("import-browser-data");
    Assert.ok(item.disabled, "Enterprise policy disables browser import");
    await fileMenu.runCommand("migrate");
    Assert.ok(wizard.notCalled, "Policy also guards the migration command");
    policy.withArgs("profileImport").returns(true);
    fileMenu.requestUpdate();
    await fileMenu.updateComplete;
    Assert.ok(!item.disabled, "Browser import is enabled when allowed");
    await fileMenu.runCommand("migrate");
    Assert.ok(
      wizard.calledOnce,
      "Allowed import still opens the migration wizard"
    );
  } finally {
    policy.restore();
    wizard.restore();
  }
});
