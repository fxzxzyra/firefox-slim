/* Any copyright is dedicated to the Public Domain.
 * http://creativecommons.org/publicdomain/zero/1.0/ */

"use strict";

const { WebChannel, WebChannelBroker } = ChromeUtils.importESModule(
  "resource://gre/modules/WebChannel.sys.mjs"
);
const { PermissionTestUtils } = ChromeUtils.importESModule(
  "resource://testing-common/PermissionTestUtils.sys.mjs"
);

const ORIGIN = "https://example.com";
const PERMISSION = "test-webchannel-permissions";

function principalFor(origin) {
  return Services.scriptSecurityManager.createContentPrincipalFromOrigin(origin);
}

function deliver(principal, command) {
  return WebChannelBroker.tryToDeliver(
    { id: "test", message: { command } },
    { principal }
  );
}

add_task(function test_web_channel_listen() {
  const channel = new WebChannel("test", Services.io.newURI(ORIGIN));
  const principal = principalFor(ORIGIN);
  const other = principalFor("https://example.org");
  const received = [];
  channel.listen((id, message, sender) => {
    received.push([id, message.command, sender.principal.originNoSuffix]);
  });
  Assert.ok(!deliver(other, "wrong-origin"));
  Assert.ok(deliver(principal, "one"));
  Assert.ok(deliver(principal, "two"));
  channel.stopListening();
  Assert.ok(!deliver(principal, "after-stop"));
  Assert.deepEqual(received, [
    ["test", "one", ORIGIN],
    ["test", "two", ORIGIN],
  ]);
});

add_task(function test_web_channel_listen_permission() {
  const channel = new WebChannel("test", PERMISSION);
  const secure = principalFor(ORIGIN);
  const insecure = principalFor("http://example.com");
  const received = [];
  channel.listen((id, message) => received.push(message.command));
  Assert.ok(!deliver(secure, "before-grant"));
  for (const principal of [secure, insecure]) {
    PermissionTestUtils.add(principal, PERMISSION, Services.perms.ALLOW_ACTION);
    registerCleanupFunction(() =>
      PermissionTestUtils.remove(principal, PERMISSION)
    );
  }
  Assert.ok(!deliver(insecure, "insecure"));
  Assert.ok(deliver(secure, "one"));
  Assert.ok(deliver(secure, "two"));
  PermissionTestUtils.remove(secure, PERMISSION);
  Assert.ok(!deliver(secure, "revoked"));
  channel.stopListening();
  Assert.deepEqual(received, ["one", "two"]);
});

add_task(function test_web_channel_constructor() {
  for (const args of [[], [undefined], [undefined, PERMISSION], ["test"]]) {
    Assert.throws(
      () => new WebChannel(...args),
      error => error.name == "Error"
    );
  }
});
