//creativecommons.org/publicdomain/zero/1.0/ */

"use strict";

const PSSVC = Cc["@mozilla.org/gfx/printsettings-service;1"].getService(
  Ci.nsIPrintSettingsService
);

function createPrintSettings(aDestination) {
  let settings = PSSVC.createNewPrintSettings();
  settings.outputFormat = Ci.nsIPrintSettings.kOutputFormatPDF;
  settings.outputDestination = aDestination;

  settings.headerStrCenter = "";
  settings.headerStrLeft = "";
  settings.headerStrRight = "";
  settings.footerStrCenter = "";
  settings.footerStrLeft = "";
  settings.footerStrRight = "";

  settings.unwriteableMarginTop = 1; /* Just to ensure settings are respected on both */
  return settings;
}

async function printToDestination(aBrowser, aDestination) {
  let tmpDir = Services.dirsvc.get("TmpD", Ci.nsIFile);
  let fileName = `printDestinationTest-${aDestination}.pdf`;
  let filePath = PathUtils.join(tmpDir.path, fileName);

  info(`Printing to ${filePath}`);

  let settings = createPrintSettings(aDestination);
  let outStream = null;
  if (aDestination == Ci.nsIPrintSettings.kOutputDestinationFile) {
    settings.toFileName = filePath;
  } else {
    is(aDestination, Ci.nsIPrintSettings.kOutputDestinationStream);
    outStream = Cc["@mozilla.org/network/file-output-stream;1"].createInstance(
      Ci.nsIFileOutputStream
    );
    let tmpFile = tmpDir.clone();
    tmpFile.append(fileName);
    outStream.init(tmpFile, -1, 0o666, 0);
    settings.outputStream = outStream;
  }

  await aBrowser.browsingContext.print(settings);

  return filePath;
}

async function assertPDFHeader(path) {
  let header = await IOUtils.read(path, { maxBytes: 5 });
  is(new TextDecoder().decode(header), "%PDF-", `${path} has a PDF header`);
}

add_task(async function testPrintToStream() {
  await PrintHelper.withTestPage(async helper => {
    let filePath = await printToDestination(
      helper.sourceBrowser,
      Ci.nsIPrintSettings.kOutputDestinationFile
    );
    let streamPath = await printToDestination(
      helper.sourceBrowser,
      Ci.nsIPrintSettings.kOutputDestinationStream
    );

    // Allow for buffering and small size differences observed in automation.
    await TestUtils.waitForCondition(async () => {
      let fileStat = await IOUtils.stat(filePath);
      let streamStat = await IOUtils.stat(streamPath);
      return (
        fileStat.size > 0 &&
        streamStat.size > 0 &&
        Math.abs(fileStat.size - streamStat.size) <= 2
      );
    }, "File and stream should have similar nonzero sizes");

    await assertPDFHeader(filePath);
    await assertPDFHeader(streamPath);
    await IOUtils.remove(filePath);
    await IOUtils.remove(streamPath);
  });
});

add_task(async function testPrintToAtomicStream() {
  await PrintHelper.withTestPage(async helper => {
    let tmpDir = Services.dirsvc.get("TmpD", Ci.nsIFile);
    let destFile = tmpDir.clone();
    destFile.append("printDestinationTest-atomic.pdf");
    let tempFile = tmpDir.clone();
    tempFile.append("printDestinationTest-atomic-1.pdf");

    const oldContents = "not a pdf";
    await IOUtils.writeUTF8(destFile.path, oldContents);

    let outStream = Cc[
      "@mozilla.org/network/atomic-file-output-stream;1"
    ].createInstance(Ci.nsIFileOutputStream);
    outStream.init(destFile, -1, 0o666, 0);
    ok(
      outStream instanceof Ci.nsISafeOutputStream,
      "Should be a safe output stream"
    );

    let settings = createPrintSettings(
      Ci.nsIPrintSettings.kOutputDestinationStream
    );
    settings.outputStream = outStream;

    ok(tempFile.exists(), "Should write to a temporary file while printing");
    is(
      await IOUtils.readUTF8(destFile.path),
      oldContents,
      "Destination should be untouched before printing"
    );

    await helper.sourceBrowser.browsingContext.print(settings);

    await assertPDFHeader(destFile.path);
    ok(!tempFile.exists(), "Temporary file should have been moved into place");

    await IOUtils.remove(destFile.path);
  });
});
