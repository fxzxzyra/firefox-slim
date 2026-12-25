/* Any copyright is dedicated to the Public Domain.
   http://creativecommons.org/publicdomain/zero/1.0/ */

const { FileTestUtils } = ChromeUtils.importESModule(
  "resource://testing-common/FileTestUtils.sys.mjs"
);

add_task(function test_browser_utility_directory() {
  const tunnel = FileTestUtils.getTestUtilityFile("ssltunnel");
  Assert.ok(tunnel.isExecutable());
});
