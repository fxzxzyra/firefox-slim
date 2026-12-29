/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

add_task(async function test_file_url_with_host() {
  for (const uri of ["file:///path", "file://example.com/path"]) {
    const channel = NetUtil.newChannel({
      uri,
      loadUsingSystemPrincipal: true,
    }).QueryInterface(Ci.nsIFileChannel);

    Assert.equal(channel.file.path, "/path", uri);
    await Assert.rejects(fetch(uri), error => error.name === "TypeError", uri);
  }
});
