/* Any copyright is dedicated to the Public Domain.
   http://creativecommons.org/publicdomain/zero/1.0/ */

"use strict";

/**
 * Ensure about:downloads actually works.
 */
add_task(async function test_about_downloads() {
  await task_resetState();
  registerCleanupFunction(task_resetState);

  await setDownloadDir();

  await task_addDownloads([
    { state: DownloadsCommon.DOWNLOAD_FINISHED },
    { state: DownloadsCommon.DOWNLOAD_PAUSED },
  ]);

  await BrowserTestUtils.withNewTab("about:blank", async browser => {
    BrowserTestUtils.startLoadingURIString(browser, "about:downloads");
    await TestUtils.waitForCondition(
      () =>
        browser.contentDocument
          ?.querySelector("view-downloads")
          ?.downloadsWindow?.document.getElementById("downloadsListBox")
          ?._placesView?._waitingForInitialData === false,
      "The downloads alias loads the unified management page and list"
    );
    ok(
      document.getElementById("cmd_find").hasAttribute("disabled"),
      "The downloads view handles search instead of the browser find bar"
    );
    await SpecialPowers.spawn(browser, [], async function () {
      const downloads = content.document.querySelector("view-downloads");
      ok(downloads, "Downloads are hosted in Firefox View");
      const downloadsDocument =
        downloads.shadowRoot.querySelector("iframe").contentDocument;
      let box = downloadsDocument.getElementById("downloadsListBox");
      ok(box, "Should have list of downloads");
      is(box.children.length, 2, "Should have 2 downloads.");
      for (let kid of box.children) {
        let desc = kid.querySelector(".downloadTarget");
        // This would just be an `is` check, but stray temp files
        // if this test (or another in this dir) ever fails could throw that off.
        ok(
          /^dm-ui-test(-\d+)?.file$/.test(desc.value),
          `Label '${desc.value}' should match 'dm-ui-test.file'`
        );
      }
      ok(box.firstChild.selected, "First item should be selected.");
    });
  });
});
