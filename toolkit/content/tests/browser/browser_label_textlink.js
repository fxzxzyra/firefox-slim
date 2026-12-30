add_task(async function () {
  await BrowserTestUtils.withNewTab(
    { gBrowser, url: "about:preferences" },
    async function (browser) {
      let newTabURL = "http://www.example.com/";
      await SpecialPowers.spawn(
        browser,
        [newTabURL],
        async function (newTabURL) {
          let doc = content.document;
          let label = doc.createXULElement("label", { is: "text-link" });
          label.href = newTabURL;
          label.id = "textlink-test";
          label.textContent = "click me";
          doc.body.append(label);
        }
      );

      async function checkClick(modifiers, background) {
        let opened = BrowserTestUtils.waitForNewTab(gBrowser, newTabURL);
        await BrowserTestUtils.synthesizeMouseAtCenter(
          "#textlink-test",
          modifiers,
          browser
        );
        let tab = await opened;
        is(
          gBrowser.selectedBrowser,
          background ? browser : tab.linkedBrowser,
          `The link opens in the ${background ? "background" : "foreground"}`
        );
        await BrowserTestUtils.removeTab(tab);
      }

      await checkClick({}, false);
      await checkClick({ ctrlKey: true, shiftKey: true }, true);
      await checkClick({ button: 1 }, false);
    }
  );
});
