/* Any copyright is dedicated to the Public Domain.
   http://creativecommons.org/publicdomain/zero/1.0/ */

"use strict";

const { getFilename, MAX_FILENAME_LENGTH } = ChromeUtils.importESModule(
  "chrome://browser/content/screenshots/fileHelpers.mjs"
);

add_task(async function document_title() {
  await BrowserTestUtils.withNewTab(MISSING_TITLE_TEST_PAGE, async browser => {
    const empty = await getFilename(null, browser);
    Assert.ok(empty.filename.endsWith(".png"));
    Assert.ok(
      !empty.filename.endsWith(" .png"),
      "An empty title leaves no trailing space"
    );

    await SpecialPowers.spawn(browser, [], () => {
      content.document.title = "Trip/2026";
    });
    const renamed = await getFilename(null, browser);
    Assert.ok(
      renamed.filename.endsWith("Trip_2026.png"),
      "The current title is safe for use as a filename"
    );
  });
});

add_task(async function long_document_titles() {
  for (const title of ["a".repeat(300), "🍇".repeat(100)]) {
    const { filename } = await getFilename(title, gBrowser.selectedBrowser);
    const leaf = PathUtils.filename(filename);
    Assert.lessOrEqual(new Blob([leaf]).size, MAX_FILENAME_LENGTH);
    Assert.ok(leaf.endsWith(".png"), "Truncation preserves the file extension");
    Assert.ok(leaf.includes(title.slice(0, 2)), "The title is not discarded");
  }
});

add_task(async function screenshot_directories() {
  const downloads = Services.dirsvc.get("DfltDwnld", Ci.nsIFile).path;
  const desktop = Services.dirsvc.get("Desk", Ci.nsIFile).path;
  const custom = await IOUtils.createUniqueDirectory(
    PathUtils.tempDir,
    "screenshots"
  );
  try {
    for (const [folder, downloadFolder, expected] of [
      [0, 1, desktop],
      [1, 0, downloads],
      [2, 1, custom],
      [3, 0, downloads], // Legacy folder falls back to system downloads.
      [4, 1, downloads],
      [4, 0, desktop],
    ]) {
      await SpecialPowers.pushPrefEnv({
        set: [
          ["browser.screenshots.folderList", folder],
          ["browser.screenshots.dir", custom],
          ["browser.download.folderList", downloadFolder],
        ],
      });
      try {
        const { filename } = await getFilename(
          "MyScreenshot",
          gBrowser.selectedBrowser
        );
        Assert.equal(
          PathUtils.parent(filename),
          expected,
          `Screenshot folder ${folder} with download folder ${downloadFolder}`
        );
      } finally {
        await SpecialPowers.popPrefEnv();
      }
    }
  } finally {
    await IOUtils.remove(custom);
  }
});
