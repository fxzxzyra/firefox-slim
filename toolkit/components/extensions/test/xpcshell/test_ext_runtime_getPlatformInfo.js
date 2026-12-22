"use strict";

function backgroundScript() {
  browser.runtime.getPlatformInfo(info => {
    let validArchs = [
      "arm",
      "arm64",
      "ppc64",
      "riscv64",
      "s390x",
      "sparc64",
      "x86-32",
      "x86-64",
    ];

    browser.test.assertEq(
      "linux",
      info.os,
      "Reports the supported operating system"
    );
    browser.test.assertTrue(
      validArchs.includes(info.arch),
      "Architecture is valid"
    );
    browser.test.notifyPass("runtime.getPlatformInfo");
  });
}

let extensionData = {
  background: backgroundScript,
};

add_task(async function () {
  let extension = ExtensionTestUtils.loadExtension(extensionData);
  await extension.startup();
  await extension.awaitFinish("runtime.getPlatformInfo");
  await extension.unload();
});
