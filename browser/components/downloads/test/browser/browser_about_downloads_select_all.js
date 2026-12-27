/* Any copyright is dedicated to the Public Domain.
   http://creativecommons.org/publicdomain/zero/1.0/ */

let gDownloadDir;

add_setup(async function () {
  await task_resetState();

  if (!gDownloadDir) {
    gDownloadDir = await setDownloadDir();
  }

  await task_addDownloads([
    {
      state: DownloadsCommon.DOWNLOAD_FINISHED,
      target: await createDownloadedFile(
        PathUtils.join(gDownloadDir, "downloaded_one.txt"),
        "Test file 1"
      ),
    },
    {
      state: DownloadsCommon.DOWNLOAD_FINISHED,
      target: await createDownloadedFile(
        PathUtils.join(gDownloadDir, "downloaded_two.txt"),
        "Test file 2"
      ),
    },
  ]);
  registerCleanupFunction(async function () {
    await task_resetState();
    await PlacesUtils.history.clear();
  });
});

add_task(async function test_select_all() {
  let win = await openDownloadsPage();

  let listbox = win.document.getElementById("downloadsListBox");
  Assert.ok(listbox, "download list box present");
  listbox.focus();
  await TestUtils.waitForCondition(
    () => listbox.children.length == 2 && listbox.selectedItems.length == 1,
    "waiting for both items to be present with one selected"
  );
  info("Select all the downloads");
  win.goDoCommand("cmd_selectAll");
  Assert.equal(
    listbox.selectedItems.length,
    listbox.children.length,
    "All the items should be selected"
  );
});

async function searchDownloads(win, query) {
  await win.customElements.whenDefined("moz-input-search");
  const input = win.document.getElementById("downloadsSearch");
  input.value = query;
  await input.updateComplete;
  input.inputEl.dispatchEvent(new win.Event("input", { bubbles: true }));
  await TestUtils.waitForCondition(
    () =>
      win.document.getElementById("downloadsListBox")._placesView.searchTerm ===
      query,
    "Download search applied"
  );
  return input;
}

add_task(async function test_search_and_select_visible_downloads() {
  const win = await openDownloadsPage();
  const listbox = win.document.getElementById("downloadsListBox");
  const input = await searchDownloads(win, "DOWNLOADED_ONE");
  const visible = () =>
    Array.from(listbox.children).filter(item => !item.hidden);
  Assert.equal(visible().length, 1, "Filename search is case insensitive");
  Assert.equal(
    listbox.selectedItems.length,
    0,
    "A new search clears the old selection"
  );
  listbox.focus();
  win.goDoCommand("cmd_selectAll");
  Assert.equal(
    listbox.selectedItems.length,
    1,
    "Select all selects only the matching download"
  );
  Assert.ok(
    !listbox.selectedItem.hidden,
    "A hidden download is never selected"
  );

  await task_addDownloads([
    {
      state: DownloadsCommon.DOWNLOAD_FINISHED,
      source: {
        url: "https://cdn.example.com/file",
        originalUrl: "https://original.example.com/search-source",
      },
      target: await createDownloadedFile(
        PathUtils.join(gDownloadDir, "late-download.txt"),
        "late"
      ),
    },
    {
      state: DownloadsCommon.DOWNLOAD_FINISHED,
      target: await createDownloadedFile(
        PathUtils.join(gDownloadDir, "downloaded_one_more.txt"),
        "match"
      ),
    },
  ]);
  await TestUtils.waitForCondition(
    () => listbox.children.length === 4,
    "New downloads arrived"
  );
  Assert.equal(visible().length, 2, "New downloads obey the current search");

  await searchDownloads(win, "ORIGINAL.EXAMPLE.COM");
  Assert.equal(
    visible().length,
    1,
    "Search matches the original URL before redirects"
  );
  Assert.equal(
    visible()[0]._shell.download.source.originalUrl,
    "https://original.example.com/search-source",
    "The original source matches"
  );
  await searchDownloads(win, "no-matching-download");
  Assert.equal(visible().length, 0, "Unmatched search shows no downloads");
  input.clear();
  await TestUtils.waitForCondition(
    () => listbox._placesView.searchTerm === "",
    "Clearing the search resets the view"
  );
  Assert.equal(visible().length, 4, "Resetting search restores all downloads");
  listbox.focus();
  win.goDoCommand("cmd_selectAll");
  Assert.equal(
    listbox.selectedItems.length,
    4,
    "Select all still selects every download without a filter"
  );
});

add_task(async function test_renamed_download_updates_search() {
  const win = await openDownloadsPage();
  const listbox = win.document.getElementById("downloadsListBox");
  await searchDownloads(win, "downloaded_one_more");
  const visible = () =>
    Array.from(listbox.children).filter(item => !item.hidden);
  Assert.equal(
    visible().length,
    1,
    "The matching download is initially visible"
  );
  const download = visible()[0]._shell.download;
  listbox.selectItem(visible()[0]);
  const target = await createDownloadedFile(
    PathUtils.join(gDownloadDir, "renamed.txt"),
    "A renamed download with different size"
  );
  download.target.path = target.path;
  await download.refresh();
  await TestUtils.waitForCondition(
    () => visible().length === 0,
    "Renaming the target updates the active search"
  );
  Assert.equal(
    listbox.selectedItems.length,
    0,
    "A newly hidden download loses selection"
  );
  await searchDownloads(win, "renamed");
  Assert.equal(visible().length, 1, "The new filename is searchable");
});
