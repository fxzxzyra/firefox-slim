/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

add_task(async function test_remoteWebNavigation_postdata() {
  const { HttpServer } = ChromeUtils.importESModule(
    "resource://testing-common/httpd.sys.mjs"
  );
  const payload = "name=firefox&value=a%2Bb";
  const postData = Cc["@mozilla.org/io/string-input-stream;1"].createInstance(
    Ci.nsIStringInputStream
  );
  postData.setByteStringData(payload);

  let received;
  const server = new HttpServer();
  server.registerPathHandler("/test", (request, response) => {
    let stream = request.bodyInputStream;
    let count = stream.available();
    received = {
      method: request.method,
      body: count ? NetUtil.readInputStreamToString(stream, count) : "",
    };
    response.write("OK");
  });
  server.start(-1);

  try {
    let { primaryScheme, primaryHost, primaryPort } = server.identity;
    let url = `${primaryScheme}://${primaryHost}:${primaryPort}/test`;
    let loaded = BrowserTestUtils.waitForNewTab(gBrowser, url, true);
    openTrustedLinkIn(url, "tab", { postData });
    BrowserTestUtils.removeTab(await loaded);
    Assert.deepEqual(received, { method: "POST", body: payload });
  } finally {
    await server.stop();
  }
});
