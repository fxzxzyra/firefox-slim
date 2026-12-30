/* Any copyright is dedicated to the Public Domain.
 * http://creativecommons.org/publicdomain/zero/1.0/ */

"use strict";

const { ServiceRequest } = ChromeUtils.importESModule(
  "resource://gre/modules/ServiceRequest.sys.mjs"
);

add_task(function test_tls_conservative() {
  const request = new ServiceRequest();
  const xhr = new XMLHttpRequest();
  for (const client of [request, xhr]) {
    client.open("GET", "https://example.com/");
    const channel = client.channel.QueryInterface(Ci.nsIHttpChannelInternal);
    Assert.strictEqual(
      channel.beConservative,
      client === request,
      "Only service requests use conservative TLS settings"
    );
  }
});

add_task(async function test_non_http_request() {
  const request = new ServiceRequest();
  request.open("GET", "data:text/plain,local");
  const loaded = new Promise((resolve, reject) => {
    request.onload = resolve;
    request.onerror = reject;
  });
  request.send();
  Assert.notEqual(request.readyState, XMLHttpRequest.DONE);
  await loaded;
  Assert.equal(request.responseText, "local");
});
