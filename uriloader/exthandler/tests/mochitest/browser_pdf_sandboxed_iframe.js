/* Any copyright is dedicated to the Public Domain.
   http://creativecommons.org/publicdomain/zero/1.0/ */

"use strict";

const { DownloadIntegration } = ChromeUtils.importESModule(
  "resource://gre/modules/DownloadIntegration.sys.mjs"
);

const HandlerService = Cc[
  "@mozilla.org/uriloader/handler-service;1"
].getService(Ci.nsIHandlerService);
const MIMEService = Cc["@mozilla.org/mime;1"].getService(Ci.nsIMIMEService);

const TEST_PATH = getRootDirectory(gTestPath).replace(
  "chrome://mochitests/content",
  "https://example.com"
);

const { saveToDisk, alwaysAsk, useSystemDefault } = Ci.nsIHandlerInfo;

add_setup(async function () {
  await SpecialPowers.pushPrefEnv({
    set: [
      ["browser.download.always_ask_before_handling_new_types", false],
      ["browser.download.useDownloadDir", false],
    ],
  });

  const originalInfo = MIMEService.getFromTypeAndExtension(
    "application/pdf",
    "pdf"
  );
  const existed = HandlerService.exists(originalInfo);
  const originalAction = originalInfo.preferredAction;
  const originalAsk = originalInfo.alwaysAskBeforeHandling;

  registerCleanupFunction(async () => {
    let publicList = await Downloads.getList(Downloads.PUBLIC);
    await publicList.removeFinished();

    if (DownloadsPanel.isVisible) {
      let hiddenPromise = BrowserTestUtils.waitForEvent(
        DownloadsPanel.panel,
        "popuphidden"
      );
      DownloadsPanel.hidePanel();
      await hiddenPromise;
    }

    let mimeInfo = MIMEService.getFromTypeAndExtension(
      "application/pdf",
      "pdf"
    );
    mimeInfo.preferredAction = originalAction;
    mimeInfo.alwaysAskBeforeHandling = originalAsk;
    if (existed) {
      HandlerService.store(mimeInfo);
    } else {
      HandlerService.remove(mimeInfo);
    }
  });
});

async function onFilePickerShown(test) {
  const { MockFilePicker } = SpecialPowers;

  MockFilePicker.init();
  MockFilePicker.returnValue = MockFilePicker.returnOK;

  const promise = new Promise(resolve => {
    MockFilePicker.showCallback = fp => {
      Assert.strictEqual(
        fp.defaultExtension,
        "pdf",
        "Default extension in filepicker should be pdf"
      );
      Assert.strictEqual(
        fp.defaultString,
        "file_pdf.pdf",
        "Default string name in filepicker should have the correct pdf file name"
      );
      setTimeout(resolve, 0);
      return Ci.nsIFilePicker.returnCancel;
    };
  });

  test();

  await promise;
  MockFilePicker.reset();
}

function waitForAcceptButtonToGetEnabled(doc) {
  let dialog = doc.querySelector("#unknownContentType");
  let button = dialog.getButton("accept");
  return TestUtils.waitForCondition(
    () => !button.disabled,
    "Wait for Accept button to get enabled"
  );
}

async function onExternalApplication(test) {
  let loaded = BrowserTestUtils.domWindowOpenedAndLoaded();
  test();
  const win = await loaded;
  is(
    win.location.href,
    "chrome://mozapps/content/downloads/unknownContentType.xhtml",
    "Should have seen the unknown content dialogWindow."
  );

  const doc = win.document;
  await waitForAcceptButtonToGetEnabled(doc);
  const dialog = doc.querySelector("#unknownContentType");
  dialog.cancelDialog();
}

async function onDownload(test, file) {
  const downloadsList = await Downloads.getList(Downloads.PUBLIC);
  const savePromise = promiseDownloadFinished(downloadsList, true);
  test();
  const download = await savePromise;
  Assert.ok(download.succeeded, "The PDF download succeeded");
  Assert.equal(download.source.url, TEST_PATH + file);
}

async function onBlockedBySandbox(test, file) {
  const stopped = TestUtils.topicObserved(
    "http-on-stop-request",
    subject => {
      const channel = subject.QueryInterface(Ci.nsIHttpChannel);
      return (
        channel.URI.spec == TEST_PATH + file &&
        channel.loadInfo.browsingContext?.top ==
          gBrowser.selectedBrowser.browsingContext
      );
    }
  );
  test();
  const [subject] = await stopped;
  const channel = subject.QueryInterface(Ci.nsIHttpChannel);
  const { sandboxFlags, triggeringSandboxFlags } = channel.loadInfo;
  Assert.ok(sandboxFlags || triggeringSandboxFlags, "The request was sandboxed");
  Assert.equal(channel.status, Cr.NS_ERROR_ABORT, "Sandbox canceled the PDF");
}

const tests = [
  {
    preferredAction: alwaysAsk,
    runTest: onExternalApplication,
    header: "preferredAction = alwaysAsk",
    file: "file_pdf.pdf",
    sandbox: "allow-downloads",
  },
  {
    preferredAction: saveToDisk,
    runTest: onFilePickerShown,
    header: "preferredAction = saveToDisk",
    file: "file_pdf.pdf",
    sandbox: "allow-downloads",
  },
  {
    preferredAction: useSystemDefault,
    runTest: onDownload,
    header: "preferredAction = useSystemDefault",
    file: "file_pdf.pdf",
    sandbox: "allow-downloads",
  },
  {
    preferredAction: alwaysAsk,
    runTest: onBlockedBySandbox,
    header: "preferredAction = alwaysAsk",
    file: "file_pdf.pdf",
  },
  {
    preferredAction: saveToDisk,
    runTest: onBlockedBySandbox,
    header: "preferredAction = saveToDisk",
    file: "file_pdf.pdf",
  },
  {
    preferredAction: useSystemDefault,
    runTest: onBlockedBySandbox,
    header: "preferredAction = useSystemDefault",
    file: "file_pdf.pdf",
  },
];

// A sandbox without allow-downloads must block every PDF handling mode.
add_task(async function test_sandboxed_pdf_download() {
  let mimeInfo;

  for (let { preferredAction, runTest, header, file, sandbox } of tests) {
    mimeInfo = MIMEService.getFromTypeAndExtension("application/pdf", "pdf");
    mimeInfo.alwaysAskBeforeHandling = preferredAction === alwaysAsk;
    mimeInfo.preferredAction = preferredAction;
    HandlerService.store(mimeInfo);

    info(`Running test: ${header}, ${sandbox ? sandbox : "no sandbox"}`);

    await runTest(() => {
      gBrowser.selectedTab = BrowserTestUtils.addTab(
        gBrowser,
        `data:text/html,<!doctype html><iframe sandbox="${sandbox ?? ""}" src=${TEST_PATH}${file}></iframe>`
      );
    }, file);

    BrowserTestUtils.removeTab(gBrowser.selectedTab);
  }
});
