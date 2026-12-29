"use strict";

const { HttpServer } = ChromeUtils.importESModule(
  "resource://testing-common/httpd.sys.mjs"
);

var httpServer = null;

function make_channel(url) {
  return NetUtil.newChannel({
    uri: url,
    loadUsingSystemPrincipal: true,
  });
}

const responseBody = "response body";

function contentHandler(metadata, response) {
  response.setHeader("Content-Type", "text/plain");
  response.bodyOutputStream.write(responseBody, responseBody.length);
}

function finish_test(request, buffer) {
  Assert.equal(buffer, "");
  httpServer.stop(do_test_finished);
}

function run_test() {
  httpServer = new HttpServer();
  httpServer.registerPathHandler("/content", contentHandler);
  httpServer.start(-1);

  httpServer.identity.add("http", "origin.example.org", 80);
  registerTestProxy("origin.example.org", {
    port: httpServer.identity.primaryPort,
  });

  var chan = make_channel("http://origin.example.org/content");
  chan.asyncOpen(new ChannelListener(finish_test, null, CL_EXPECT_FAILURE));
  chan.cancel(Cr.NS_BINDING_ABORTED);
  do_test_pending();
}
