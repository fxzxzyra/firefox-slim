/* Any copyright is dedicated to the Public Domain.
 * http://creativecommons.org/publicdomain/zero/1.0/ */

"use strict";

const { WebChannel, WebChannelBroker } = ChromeUtils.importESModule(
  "resource://gre/modules/WebChannel.sys.mjs"
);

add_task(function test_web_channel_broker_listener() {
  const uri = Services.io.newURI("https://example.com");
  const principal = Services.scriptSecurityManager.createContentPrincipal(uri, {});
  const first = new WebChannel("shared", uri);
  const second = new WebChannel("shared", uri);
  const received = [];

  function send(id) {
    return WebChannelBroker.tryToDeliver(
      { id, message: { command: "hello" } },
      { principal }
    );
  }

  Assert.ok(!send("shared"));
  first.listen((id, message) => {
    received.push(["first", id, message.command]);
    first.stopListening();
  });
  second.listen((id, message) => received.push(["second", id, message.command]));
  Assert.ok(!send("other"));
  Assert.ok(send("shared"));
  Assert.ok(send("shared"));
  second.stopListening();
  Assert.ok(!send("shared"));
  Assert.deepEqual(received, [
    ["first", "shared", "hello"],
    ["second", "shared", "hello"],
    ["second", "shared", "hello"],
  ]);
});
