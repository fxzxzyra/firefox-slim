/* Any copyright is dedicated to the Public Domain.
 * http://creativecommons.org/publicdomain/zero/1.0/ */
/* import-globals-from browser_content_sandbox_utils.js */
"use strict";

Services.scriptloader.loadSubScript(
  "chrome://mochitests/content/browser/" +
    "security/sandbox/test/browser_content_sandbox_utils.js",
  this
);

Services.scriptloader.loadSubScript(
  "chrome://mochitests/content/browser/" +
    "security/sandbox/test/browser_content_sandbox_fs_tests.js",
  this
);

SimpleTest.requestCompleteLog();

add_setup(async function setup() {
  const profile = GetProfileDir();
  Assert.ok(GetHomeSubdir(".config").isDirectory());
  Assert.ok(GetDir(Services.env.get("XDG_DATA_HOME")).contains(profile));
  Assert.ok(!GetDir(Services.env.get("XDG_CONFIG_HOME")).contains(profile));
  sanityChecks();
});

add_task(testFileAccessAllPlatforms); // eslint-disable-line no-undef
add_task(testFileAccessLinuxOnly); // eslint-disable-line no-undef
add_task(cleanupBrowserTabs); // eslint-disable-line no-undef
