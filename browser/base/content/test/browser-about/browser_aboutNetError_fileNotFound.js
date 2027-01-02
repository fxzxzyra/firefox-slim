/* Any copyright is dedicated to the Public Domain.
 * http://creativecommons.org/publicdomain/zero/1.0/ */

"use strict";

add_task(async function test_fileNotFound_path() {
  for (const [url, expectedPath] of [
    ["file:///this/path/does/not/exist.html", "/this/path/does/not/exist.html"],
    [
      "file:///path%20with%20spaces/missing%20file.html",
      "/path with spaces/missing file.html",
    ],
    ["file:///a:notes/missing.html", "/a:notes/missing.html"],
    ["file:///path/to/file.html?v=2&lang=en#section", "/path/to/file.html"],
  ]) {
    const tab = await openErrorPage(url);
    try {
      await SpecialPowers.spawn(
        tab.linkedBrowser,
        [expectedPath],
        async path => {
          const getCard = () =>
            content.document.querySelector("net-error-card")?.wrappedJSObject;
          await ContentTaskUtils.waitForCondition(
            () => getCard()?.errorIntro?.textContent,
            "Wait for the file error to render"
          );
          const card = getCard();
          const intro = card.errorIntro.textContent;
          Assert.ok(
            intro.includes(path),
            `The error page displays the decoded absolute path ${path}`
          );
          Assert.ok(
            !intro.includes("v=2") && !intro.includes("#section"),
            "The displayed path excludes the query and fragment"
          );
          Assert.ok(!card.tryAgainButton, "Missing files cannot be retried");
        }
      );
    } finally {
      BrowserTestUtils.removeTab(tab);
    }
  }
});
