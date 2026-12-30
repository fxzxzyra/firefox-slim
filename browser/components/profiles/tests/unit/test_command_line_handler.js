/* Any copyright is dedicated to the Public Domain.
https://creativecommons.org/publicdomain/zero/1.0/ */

"use strict";

const { TestUtils } = ChromeUtils.importESModule(
  "resource://testing-common/TestUtils.sys.mjs"
);

let handler;

add_setup(async () => {
  await initSelectableProfileService();
  handler = Cc[
    "@mozilla.org/browser/selectable-profiles-service-clh;1"
  ].createInstance(Ci.nsICommandLineHandler);
});

add_task(async function test_profiles_update() {
  const updated = TestUtils.topicObserved(
    "sps-profiles-updated",
    (_, source) => source === "remote"
  );
  const cmdLine = Cu.createCommandLine(
    ["--profiles-updated"],
    null,
    Ci.nsICommandLine.STATE_REMOTE_AUTO
  );
  handler.handle(cmdLine);
  Assert.ok(cmdLine.preventDefault);
  Assert.equal(cmdLine.length, 0);
  await updated;
});

add_task(function test_external_urls_pass_through() {
  const args = ["-url", "https://example.org/", "-url-background", "about:blank"];
  const cmdLine = Cu.createCommandLine(
    args,
    null,
    Ci.nsICommandLine.STATE_REMOTE_EXPLICIT
  );
  handler.handle(cmdLine);
  Assert.ok(!cmdLine.preventDefault);
  Assert.equal(cmdLine.length, args.length);
  args.forEach((arg, i) => Assert.equal(cmdLine.getArgument(i), arg));
});
