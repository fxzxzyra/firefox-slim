/* Any copyright is dedicated to the Public Domain.
 * http://creativecommons.org/publicdomain/zero/1.0/ */

"use strict";

const TEST_URL = "https://example.com/";
const TEST_URL1 = "https://example.com/otherbrowser/";

add_setup(async function () {
  await PlacesUtils.bookmarks.eraseEverything();

  registerCleanupFunction(async function () {
    await PlacesUtils.bookmarks.eraseEverything();
  });
});

add_task(async function paste() {
  await withSidebarTree("bookmarks", async function (view) {
    view.place = `place:parent=${PlacesUtils.bookmarks.toolbarGuid}`;

    let bookmarks = await PlacesUtils.bookmarks.insertTree({
      guid: PlacesUtils.bookmarks.toolbarGuid,
      children: [
        {
          url: TEST_URL,
          title: "0",
        },
        {
          url: TEST_URL1,
          title: "1",
        },
      ],
    });

    Assert.equal(
      view.view.rowCount,
      2,
      "Should have the right amount of items in the view"
    );

    view.selectItems([bookmarks[0].guid]);

    await promiseClipboard(() => {
      info("Cutting selection");
      view.controller.cut();
    }, PlacesUtils.TYPE_X_MOZ_PLACE);

    assertItemsHighlighted(view, 1);

    view.selectItems([bookmarks[1].guid]);

    info("Pasting clipboard");
    await view.controller.paste();

    assertItemsHighlighted(view, 0);

    // And now repeat the other way around to make sure.

    await promiseClipboard(() => {
      info("Cutting selection");
      view.controller.cut();
    }, PlacesUtils.TYPE_X_MOZ_PLACE);

    assertItemsHighlighted(view, 1);

    view.selectItems([bookmarks[0].guid]);

    info("Pasting clipboard");
    await view.controller.paste();

    assertItemsHighlighted(view, 0);
  });
});

function assertItemsHighlighted(view, expectedItems) {
  let column = view.view._tree.columns[0];
  // Check the properties of the cells to make sure nothing has a cut highlight.
  let highlighedItems = 0;
  for (let i = 0; i < view.view.rowCount; i++) {
    if (view.view.getCellProperties(i, column).includes("cutting")) {
      highlighedItems++;
    }
  }

  Assert.equal(
    highlighedItems,
    expectedItems,
    "Should have the correct amount of items highlighed"
  );
}
