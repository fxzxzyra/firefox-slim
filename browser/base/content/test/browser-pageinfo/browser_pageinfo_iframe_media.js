/* Check proper media data retrieval in case of iframe */

const TEST_PATH = getRootDirectory(gTestPath).replace(
  "chrome://mochitests/content",
  // eslint-disable-next-line sdl/no-insecure-url
  "http://example.com"
);

add_task(async function test_all_images_mentioned() {
  await BrowserTestUtils.withNewTab(
    TEST_PATH + "iframes.html",
    async function () {
      let pageInfo = BrowserCommands.pageInfo(
        gBrowser.selectedBrowser.currentURI.spec,
        "mediaTab"
      );
      await BrowserTestUtils.waitForEvent(pageInfo, "page-info-init");

      let imageTree = pageInfo.document.getElementById("imagetree");
      let imageRowsNum = imageTree.view.rowCount;

      ok(imageTree, "Image tree is null (media tab is broken)");
      Assert.equal(
        imageRowsNum,
        2,
        "Number of media items listed: " + imageRowsNum + ", should be 2"
      );

      const address = imageTree.columns.getNamedColumn("image-address");
      const getAddresses = () =>
        [0, 1].map(row => imageTree.view.getCellText(row, address));
      const expected = getAddresses().sort((a, b) => a.localeCompare(b));
      Assert.notEqual(expected[0], expected[1]);

      address.element.click();
      Assert.deepEqual(getAddresses(), expected);

      // Another frame reports the same background after its row has moved.
      const url = TEST_PATH + "moz.png?a";
      await pageInfo.addImage({ url, type: "bg-img", altNotProvided: true });
      const count = imageTree.columns.getNamedColumn("image-count");
      Assert.equal(imageTree.view.rowCount, 2);
      Assert.equal(imageTree.view.getCellText(expected.indexOf(url), count), "2");

      address.element.click();
      Assert.deepEqual(getAddresses(), expected.reverse());
      Assert.ok(imageTree.view.selection.isSelected(0));

      pageInfo.close();
    }
  );
});
