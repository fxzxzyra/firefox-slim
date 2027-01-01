add_task(async function testWhitespaceSelectionInFrame() {
  const url =
    "data:text/html,<iframe srcdoc='<pre>text<span> </span>text</pre>'></iframe>";
  const { SearchService } = ChromeUtils.importESModule(
    "moz-src:///toolkit/components/search/SearchService.sys.mjs"
  );
  await SearchService.init();
  await BrowserTestUtils.withNewTab(url, async browser => {
    let frame = browser.browsingContext.children[0];
    await SpecialPowers.spawn(frame, [], () => {
      content.focus();
      let selection = content.getSelection();
      selection.selectAllChildren(content.document.querySelector("span"));
      Assert.equal(selection.toString(), " ", "Only whitespace is selected");
    });

    let menu = document.getElementById("contentAreaContextMenu");
    let shown = BrowserTestUtils.waitForPopupEvent(menu, "shown");
    await BrowserTestUtils.synthesizeMouseAtCenter(
      "span",
      { type: "contextmenu", button: 2 },
      frame
    );
    await shown;

    ok(!document.getElementById("frame").hidden, "The frame menu is available");
    ok(
      document.getElementById("context-searchselect").hidden,
      "Whitespace does not offer a search"
    );
    ok(
      document.getElementById("frame-sep").hidden,
      "No separator is needed before the frame menu"
    );

    let hidden = BrowserTestUtils.waitForPopupEvent(menu, "hidden");
    menu.hidePopup();
    await hidden;
  });
});
