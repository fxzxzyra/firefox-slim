/* Any copyright is dedicated to the Public Domain.
   http://creativecommons.org/publicdomain/zero/1.0/ */

/* globals ImageDecoder */
/* import-globals-from clipboard_helper.js */

"use strict";

function getLoadContext() {
  return SpecialPowers.wrap(window).docShell.QueryInterface(Ci.nsILoadContext);
}

// Get clipboard data to paste.
async function getPNGFromClipboard(clipboard) {
  let trans = Cc["@mozilla.org/widget/transferable;1"].createInstance(
    Ci.nsITransferable
  );
  trans.init(getLoadContext());
  trans.addDataFlavor("image/png");
  clipboard.getData(
    trans,
    Ci.nsIClipboard.kGlobalClipboard,
    SpecialPowers.wrap(window).browsingContext.currentWindowContext
  );
  let obj = SpecialPowers.createBlankObject();
  trans.getTransferData("image/png", obj);
  let rawStream = obj.value.QueryInterface(Ci.nsIInputStream);

  let stream = Cc["@mozilla.org/binaryinputstream;1"].createInstance();
  stream.QueryInterface(Ci.nsIBinaryInputStream);

  stream.setInputStream(rawStream);

  let size = stream.available();
  let data = new ArrayBuffer(size);
  stream.readArrayBuffer(size, data);

  let decoder = new ImageDecoder({ type: "image/png", data });
  let { image } = await decoder.decode();
  return image;
}

add_setup(async function init() {
  await cleanupAllClipboard();
  SimpleTest.registerCleanupFunction(cleanupAllClipboard);
});

add_task(async function test_copy() {
  await SimpleTest.promiseClipboardChange(
    () =>
      clipboard.hasDataMatchingFlavors(
        ["image/png"],
        Ci.nsIClipboard.kGlobalClipboard
      ),
    () => {
      SpecialPowers.setCommandNode(
        window,
        document.getElementById("pngWithTransparency")
      );
      SpecialPowers.doCommand(window, "cmd_copyImageContents");
    }
  );

  // Get the data from the clipboard
  let imagePng = await getPNGFromClipboard(clipboard);

  // Make sure the resulting PNG has transparency
  // by drawing on a canvas
  let canvas = document.getElementById("targetCanvas");
  let ctx = canvas.getContext("2d");

  ctx.drawImage(imagePng, 0, 0);
  imagePng.close();

  is(ctx.getImageData(0, 0, 1, 1).data[3], 0, "The corner stays transparent");
  const center = ctx.getImageData(100, 100, 1, 1).data;
  is(center[0], 255, "The circle is red");
  is(center[1], 0, "The circle contains no green");
  is(center[2], 0, "The circle contains no blue");
  is(center[3], 255, "The circle stays opaque");
});
