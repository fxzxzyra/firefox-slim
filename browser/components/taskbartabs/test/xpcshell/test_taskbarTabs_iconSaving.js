/* Any copyright is dedicated to the Public Domain.
http://creativecommons.org/publicdomain/zero/1.0/ */

"use strict";

ChromeUtils.defineESModuleGetters(this, {
  sinon: "resource://testing-common/Sinon.sys.mjs",
  ShellService: "moz-src:///browser/components/shell/ShellService.sys.mjs",
  TaskbarTabsPin:
    "moz-src:///browser/components/taskbartabs/TaskbarTabsPin.sys.mjs",
  TaskbarTabsUtils:
    "moz-src:///browser/components/taskbartabs/TaskbarTabsUtils.sys.mjs",
  XPCOMUtils: "resource://gre/modules/XPCOMUtils.sys.mjs",
});

XPCOMUtils.defineLazyServiceGetters(this, {
  imgTools: ["@mozilla.org/image/tools;1", Ci.imgITools],
});

sinon.stub(ShellService, "createLinuxDesktopEntry").resolves();
sinon.spy(ShellService, "writeShortcutIcon");

registerCleanupFunction(() => {
  sinon.restore();
});

// Favicons are written to the profile directory, ensure it exists.
do_get_profile();

let gPngFavicon;
let gSvgFavicon;
add_setup(async () => {
  const pngFile = do_get_file("favicon-normal16.png");
  const pngData = await IOUtils.read(pngFile.path);
  gPngFavicon = Services.io.newURI(
    `data:image/png;base64,${pngData.toBase64()}`
  );

  const svgFile = do_get_file("icon.svg");
  const svgData = await IOUtils.read(svgFile.path);
  gSvgFavicon = Services.io.newURI(
    `data:image/svg+xml;base64,${svgData.toBase64()}`
  );
});

async function testWrittenIconFile(aIconFile) {
  const data = await IOUtils.read(aIconFile.path);
  const imgContainer = imgTools.decodeImageFromArrayBuffer(
    data.buffer,
    ShellService.shortcutIconType.mimeType
  );
  equal(
    imgContainer.width,
    256,
    "Image written to disk should be 256px width."
  );
  equal(
    imgContainer.height,
    256,
    "Image written to disk should be 256px height."
  );
}

const url = Services.io.newURI("https://www.test.com");
const userContextId = 0;

const registry = createInMemoryRegistry();
const taskbarTab = createTaskbarTab(registry, url, userContextId);

async function checkPinnedIcon(uri) {
  sinon.resetHistory();
  const img = await TaskbarTabsUtils._imageFromLocalURI(uri);
  const { desktopEntryId } = await TaskbarTabsPin.pinTaskbarTab(taskbarTab, img);
  Assert.ok(desktopEntryId, "The desktop entry was created");
  const iconFile = TaskbarTabsUtils.getIconFile(taskbarTab.id);
  Assert.equal(ShellService.writeShortcutIcon.firstCall.args[1], img);
  Assert.equal(
    ShellService.createLinuxDesktopEntry.firstCall.args[3],
    iconFile.path,
    "The desktop entry uses the saved icon"
  );
  await testWrittenIconFile(iconFile);
  await IOUtils.remove(iconFile.path);
}

add_task(async function test_pin_saves_raster_icon() {
  await checkPinnedIcon(gPngFavicon);
});

add_task(async function test_pin_saves_vector_icon() {
  await checkPinnedIcon(gSvgFavicon);
});
