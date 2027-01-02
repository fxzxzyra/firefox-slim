/* Make sure that netError won't allow HTML injection through badcert parameters.  See bug 441169. */
add_task(async function testErrorDescriptionIsPlainText() {
  const description = '<span id="test_span">example</span>';
  for (const error of ["nssBadCert", "generic"]) {
    await BrowserTestUtils.withNewTab("about:blank", async browser => {
      const params = new URLSearchParams({
        e: error,
        u: "https://example.com/",
        d: description,
      });
      const failed = BrowserTestUtils.waitForErrorPage(browser);
      await SpecialPowers.spawn(browser, [params.toString()], query => {
        content.location = "about:neterror?" + query;
      });
      await failed;
      await SpecialPowers.spawn(browser, [error, description], (code, text) => {
        const doc = content.document;
        const card = doc.querySelector("net-error-card");
        Assert.ok(!doc.getElementById("test_span"));
        Assert.ok(
          !card.shadowRoot.getElementById("test_span"),
          "Error parameters do not create elements in the card"
        );
        if (code === "generic") {
          Assert.equal(
            card.wrappedJSObject.errorIntro.textContent,
            text,
            "The supplied description is rendered as text"
          );
        }
      });
    });
  }
});
