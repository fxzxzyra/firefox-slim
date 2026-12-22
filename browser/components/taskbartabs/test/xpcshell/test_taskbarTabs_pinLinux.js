/* Any copyright is dedicated to the Public Domain.
http://creativecommons.org/publicdomain/zero/1.0/ */

"use strict";

ChromeUtils.importGlobalProperties(["DOMException"]);

ChromeUtils.defineESModuleGetters(this, {
  MockRegistrar: "resource://testing-common/MockRegistrar.sys.mjs",
  sinon: "resource://testing-common/Sinon.sys.mjs",
  ShellService: "moz-src:///browser/components/shell/ShellService.sys.mjs",
  TaskbarTabsPin:
    "moz-src:///browser/components/taskbartabs/TaskbarTabsPin.sys.mjs",
  TaskbarTabsRegistry:
    "moz-src:///browser/components/taskbartabs/TaskbarTabsRegistry.sys.mjs",
  XPCOMUtils: "resource://gre/modules/XPCOMUtils.sys.mjs",
});

XPCOMUtils.defineLazyServiceGetters(this, {
  imgTools: ["@mozilla.org/image/tools;1", Ci.imgITools],
});

const gRegistry = createInMemoryRegistry();

sinon
  .stub(ShellService, "writeShortcutIcon")
  .callsFake(file => IOUtils.write(file.path, new Uint8Array()));
sinon.stub(ShellService, "createLinuxDesktopEntry").resolves();
sinon.stub(ShellService, "deleteLinuxDesktopEntry").resolves();
sinon.stub(ShellService, "shellService").value({
  getGlibPrgname() {
    return "glib.mock.prgname";
  },
});

registerCleanupFunction(() => {
  sinon.restore();
});

// Favicons are written to the profile directory, ensure it exists.
do_get_profile();

function checkCreateLinuxDesktopEntryCall(aTaskbarTab) {
  Assert.equal(
    ShellService.createLinuxDesktopEntry.callCount,
    1,
    "createLinuxDesktopEntry was called once."
  );
  Assert.equal(
    ShellService.createLinuxDesktopEntry.firstCall.args[0],
    "glib.mock.prgname.webapp-" + aTaskbarTab.id,
    "Correct application ID was specified."
  );
  Assert.equal(
    ShellService.createLinuxDesktopEntry.firstCall.args[1],
    aTaskbarTab.name,
    "Correct name was specified."
  );
  Assert.ok(
    ShellService.createLinuxDesktopEntry.firstCall.args[2].includes(
      "-taskbar-tab"
    ),
    "Reasonable arguments were specified."
  );
}

add_task(async function test_pinCreatesDesktopEntry() {
  const parsedURI = Services.io.newURI("https://www.example.com");
  const taskbarTab = createTaskbarTab(gRegistry, parsedURI, 0);
  sinon.resetHistory();
  const owner = {};

  Assert.equal(
    (
      await TaskbarTabsPin.pinTaskbarTab(taskbarTab, undefined, {
        window: owner,
      })
    ).desktopEntryId,
    "glib.mock.prgname.webapp-" + taskbarTab.id,
    "Expected desktop entry ID is returned"
  );

  checkCreateLinuxDesktopEntryCall(taskbarTab);
  Assert.strictEqual(
    ShellService.createLinuxDesktopEntry.firstCall.args[4].window,
    owner,
    "Pass the owning window to the desktop-entry portal"
  );
  const desktopEntryId = ShellService.createLinuxDesktopEntry.firstCall.args[0];
  gRegistry.patchTaskbarTab(taskbarTab, { desktopEntryId });
  await TaskbarTabsPin.unpinTaskbarTab(taskbarTab);
  Assert.deepEqual(
    ShellService.deleteLinuxDesktopEntry.firstCall.args,
    [desktopEntryId],
    "Uninstall removes the same desktop entry that was installed"
  );
  gRegistry.removeTaskbarTab(taskbarTab.id);
});

// The display name is independent of the desktop entry ID.
add_task(async function test_pinUnusualName() {
  const parsedURI = Services.io.newURI("https://another.test");
  const invalidTaskbarTab = createTaskbarTab(gRegistry, parsedURI, 0, {
    manifest: {
      name: "** :\t\r\n \\\\ >> Not a valid. filename??! << // |||: **.",
    },
  });
  sinon.resetHistory();

  Assert.equal(
    (await TaskbarTabsPin.pinTaskbarTab(invalidTaskbarTab)).desktopEntryId,
    "glib.mock.prgname.webapp-" + invalidTaskbarTab.id,
    "Expected desktop entry ID is returned"
  );

  checkCreateLinuxDesktopEntryCall(invalidTaskbarTab);
  gRegistry.removeTaskbarTab(invalidTaskbarTab.id);
});

add_task(async function test_pinCancelled() {
  const taskbarTab = createTaskbarTab(
    gRegistry,
    Services.io.newURI("https://example.com"),
    0
  );
  ShellService.createLinuxDesktopEntry.rejects(
    new DOMException("Portal request cancelled", "AbortError")
  );
  try {
    Assert.deepEqual(
      await TaskbarTabsPin.pinTaskbarTab(taskbarTab),
      { desktopEntryId: null, rejected: true },
      "Report a cancelled portal request without saving a shortcut"
    );
  } finally {
    ShellService.createLinuxDesktopEntry.resolves();
    gRegistry.removeTaskbarTab(taskbarTab.id);
  }
});

add_task(async function test_unpin() {
  const parsedURI = Services.io.newURI("https://example.com");
  const tt = createTaskbarTab(gRegistry, parsedURI, 0);
  gRegistry.patchTaskbarTab(tt, {
    desktopEntryId: "this.is.an.app.id",
  });

  sinon.resetHistory();
  await TaskbarTabsPin.unpinTaskbarTab(tt);

  Assert.equal(
    ShellService.deleteLinuxDesktopEntry.callCount,
    1,
    "deleteLinuxDesktopEntry was called once"
  );
  Assert.deepEqual(
    ShellService.deleteLinuxDesktopEntry.firstCall.args,
    ["this.is.an.app.id"],
    "deleteLinuxDesktopEntry was called with the stored desktop entry ID"
  );
});
