const PHISH_URL = "https://www.itisatrap.org/firefox/its-a-trap.html";
const MALWARE_URL = "https://www.itisatrap.org/firefox/its-an-attack.html";

add_setup(async function setupClassifier() {
  await SpecialPowers.pushPrefEnv({
    set: [
      [
        "urlclassifier.malwareTable",
        "moztest-malware-simple,moztest-unwanted-simple,moztest-harmful-simple",
      ],
      ["urlclassifier.phishTable", "moztest-phish-simple"],
    ],
  });
});

async function loadTestPage(browser, url, expectedError = null) {
  let loaded = BrowserTestUtils.browserLoaded(browser, {
    wantLoad: url,
    maybeErrorPage: true,
  });
  BrowserTestUtils.startLoadingURIString(browser, url);
  let documentURI = await loaded;
  if (expectedError) {
    checkBlockedPage(documentURI, expectedError);
  } else {
    Assert.equal(documentURI, url, "The requested document loaded");
  }
}

function checkBlockedPage(documentURI, expectedError) {
  let uri = new URL(documentURI);
  Assert.equal(uri.protocol, "about:");
  Assert.equal(uri.pathname, "blocked");
  Assert.equal(uri.searchParams.get("e"), expectedError);
}
