/* Any copyright is dedicated to the Public Domain.
   http://creativecommons.org/publicdomain/zero/1.0/ */

"use strict";

/** @import { MozOption } from '../../../../toolkit/content/widgets/moz-select/moz-select.mjs';*/

const { HandlerServiceTestUtils } = ChromeUtils.importESModule(
  "resource://testing-common/HandlerServiceTestUtils.sys.mjs"
);

const TEST_PATH = getRootDirectory(gTestPath).replace(
  "chrome://mochitests/content",
  "https://example.com"
);

const HandlerService = Cc[
  "@mozilla.org/uriloader/handler-service;1"
].getService(Ci.nsIHandlerService);
const MIMEService = Cc["@mozilla.org/mime;1"].getService(Ci.nsIMIMEService);

add_setup(function () {
  for (const [type, extension] of [
    ["application/pdf", "pdf"],
    ["image/svg+xml", "svg"],
  ]) {
    const handler = MIMEService.getFromTypeAndExtension(type, extension);
    const existed = HandlerService.exists(handler);
    const action = handler.preferredAction;
    const ask = handler.alwaysAskBeforeHandling;
    registerCleanupFunction(() => {
      const restored = MIMEService.getFromTypeAndExtension(type, extension);
      restored.preferredAction = action;
      restored.alwaysAskBeforeHandling = ask;
      if (existed) {
        HandlerService.store(restored);
      } else {
        HandlerService.remove(restored);
      }
    });
    // PDF is an ordinary download type, so create its preferences row without
    // relying on a built-in viewer or a handler installed on the test host.
    if (type === "application/pdf") {
      handler.preferredAction = Ci.nsIHandlerInfo.saveToDisk;
      handler.alwaysAskBeforeHandling = false;
      HandlerService.store(handler);
    }
  }
});

async function getCategoryItem(mimeType = "application/pdf") {
  let appHandlerInitialized = TestUtils.topicObserved("app-handler-loaded");
  await openPreferencesViaOpenPreferencesAPI("downloads", { leaveOpen: true });
  info("Preferences page opened on the downloads pane.");
  await appHandlerInitialized;

  let win = gBrowser.selectedBrowser.contentWindow;
  let container = win.document.getElementById("applicationsHandlersView");
  await container.updateComplete;

  return container.querySelector(`moz-box-item[type='${mimeType}']`);
}

/**
 * Selects provided actions menu dropdown item
 * and sets it as the actions menu value.
 *
 * @param {MozOption} item
 * @returns {Promise<void>}
 */
async function selectItemInPopup(item) {
  let list = item.closest(".actionsMenu");

  list.value = item.value;
  /**
   * Must trigger change manually to replicate
   * what the component does after selecting an option.
   */
  list.dispatchEvent(new CustomEvent("change"));

  await list.updateComplete;
  return item;
}

function downloadHadFinished(publicList) {
  return new Promise(resolve => {
    publicList.addView({
      onDownloadChanged(download) {
        if (download.succeeded || download.error) {
          publicList.removeView(this);
          resolve(download);
        }
      },
    });
  });
}

async function removeTheFile(download) {
  Assert.ok(
    await IOUtils.exists(download.target.path),
    "The file should have been downloaded."
  );

  try {
    info("removing " + download.target.path);
    await IOUtils.remove(download.target.path);
  } catch (ex) {
    info("The file " + download.target.path + " is not removed, " + ex);
  }
}

add_task(async function alwaysAskPreferenceWorks() {
  await SpecialPowers.pushPrefEnv({
    set: [
      ["browser.download.always_ask_before_handling_new_types", false],
      ["browser.download.useDownloadDir", true],
    ],
  });

  let pdfCategory = await getCategoryItem();
  let list = pdfCategory.querySelector(".actionsMenu");

  let alwaysAskItem = list.querySelector(
    `moz-option[action='${Ci.nsIHandlerInfo.alwaysAsk}']`
  );
  await selectItemInPopup(alwaysAskItem);
  Assert.equal(
    list.value,
    Ci.nsIHandlerInfo.alwaysAsk + "",
    "Should have selected 'always ask' for pdf"
  );
  let alwaysAskBeforeHandling = HandlerServiceTestUtils.getHandlerInfo(
    pdfCategory.getAttribute("type")
  ).alwaysAskBeforeHandling;
  Assert.ok(
    alwaysAskBeforeHandling,
    "Should have turned on 'always asking before handling'"
  );

  let domWindowPromise = BrowserTestUtils.domWindowOpenedAndLoaded();
  let loadingTab = await BrowserTestUtils.openNewForegroundTab({
    gBrowser,
    opening: TEST_PATH + "empty_pdf_file.pdf",
    waitForLoad: false,
    waitForStateStop: true,
  });

  let domWindow = await domWindowPromise;
  let dialog = domWindow.document.querySelector("#unknownContentType");
  let button = dialog.getButton("cancel");

  await TestUtils.waitForCondition(
    () => !button.disabled,
    "Wait for Cancel button to get enabled"
  );
  Assert.ok(dialog, "Dialog should be shown");
  dialog.cancelDialog();
  BrowserTestUtils.removeTab(loadingTab);

  gBrowser.removeCurrentTab();
});

add_task(async function handleInternallyPreferenceWorks() {
  await SpecialPowers.pushPrefEnv({
    set: [
      ["browser.download.always_ask_before_handling_new_types", false],
      ["browser.download.useDownloadDir", true],
      ["browser.download.force_save_internally_handled_attachments", false],
    ],
  });
  const mimeInfo = MIMEService.getFromTypeAndExtension("image/svg+xml", "svg");
  mimeInfo.preferredAction = Ci.nsIHandlerInfo.saveToDisk;
  mimeInfo.alwaysAskBeforeHandling = false;
  HandlerService.store(mimeInfo);

  const svgCategory = await getCategoryItem("image/svg+xml");
  Assert.ok(svgCategory);
  const list = svgCategory.querySelector(".actionsMenu");
  const internalItem = list.querySelector(
    `moz-option[action='${Ci.nsIHandlerInfo.handleInternally}']`
  );
  Assert.ok(internalItem);
  await selectItemInPopup(internalItem);
  Assert.equal(list.value, internalItem.value);
  Assert.equal(
    MIMEService.getFromTypeAndExtension("image/svg+xml", "svg").preferredAction,
    Ci.nsIHandlerInfo.handleInternally
  );

  const publicList = await Downloads.getList(Downloads.PUBLIC);
  registerCleanupFunction(() => publicList.removeFinished());
  const finished = downloadHadFinished(publicList);
  const opened = BrowserTestUtils.waitForNewTab(
    gBrowser,
    url => url.startsWith("file:") && url.endsWith(".svg"),
    true,
    true
  );
  const loadingTab = await BrowserTestUtils.openNewForegroundTab({
    gBrowser,
    opening: TEST_PATH + "file_image_svgxml.svg",
    waitForLoad: false,
    waitForStateStop: true,
  });
  const download = await finished;
  Assert.ok(download.succeeded);
  const viewedTab = await opened;
  Assert.equal(
    Services.io
      .newURI(viewedTab.linkedBrowser.currentURI.spec)
      .QueryInterface(Ci.nsIFileURL).file.path,
    download.target.path
  );
  await SpecialPowers.spawn(viewedTab.linkedBrowser, [], () => {
    Assert.equal(
      content.document.documentElement.namespaceURI,
      "http://www.w3.org/2000/svg"
    );
    Assert.equal(content.document.documentElement.localName, "svg");
  });
  BrowserTestUtils.removeTab(viewedTab);
  BrowserTestUtils.removeTab(loadingTab);
  await removeTheFile(download);
  gBrowser.removeCurrentTab();
});

add_task(async function saveToDiskPreferenceWorks() {
  await SpecialPowers.pushPrefEnv({
    set: [
      ["browser.download.always_ask_before_handling_new_types", false],
      ["browser.download.useDownloadDir", true],
    ],
  });

  let pdfCategory = await getCategoryItem();
  let list = pdfCategory.querySelector(".actionsMenu");

  let saveToDiskItem = list.querySelector(
    `moz-option[action='${Ci.nsIHandlerInfo.saveToDisk}']`
  );

  await selectItemInPopup(saveToDiskItem);
  Assert.equal(
    list.value,
    saveToDiskItem.value,
    "Should have selected 'save to disk' for pdf"
  );

  let publicList = await Downloads.getList(Downloads.PUBLIC);
  registerCleanupFunction(async () => {
    await publicList.removeFinished();
  });

  let downloadFinishedPromise = downloadHadFinished(publicList);

  let loadingTab = await BrowserTestUtils.openNewForegroundTab({
    gBrowser,
    opening: TEST_PATH + "empty_pdf_file.pdf",
    waitForLoad: false,
    waitForStateStop: true,
  });

  let download = await downloadFinishedPromise;
  BrowserTestUtils.removeTab(loadingTab);

  await removeTheFile(download);

  gBrowser.removeCurrentTab();
});

add_task(async function useSystemDefaultPreferenceWorks() {
  await SpecialPowers.pushPrefEnv({
    set: [
      ["browser.download.always_ask_before_handling_new_types", false],
      ["browser.download.useDownloadDir", true],
    ],
  });

  let pdfCategory = await getCategoryItem();
  let list = pdfCategory.querySelector(".actionsMenu");

  let useSystemDefaultItem = list.querySelector(
    `moz-option[action='${Ci.nsIHandlerInfo.useSystemDefault}']`
  );

  // Whether there's a "use default" item depends on the OS, there might not be a system default viewer.
  if (!useSystemDefaultItem) {
    info(
      "No 'Use default' item, so no testing for setting 'use system default' preference"
    );
    gBrowser.removeCurrentTab();
    return;
  }

  await selectItemInPopup(useSystemDefaultItem);
  Assert.equal(
    list.value,
    useSystemDefaultItem.value,
    "Should have selected 'use system default' for pdf"
  );

  let oldLaunchFile = DownloadIntegration.launchFile;

  let waitForLaunchFileCalled = new Promise(resolve => {
    DownloadIntegration.launchFile = resolve;
  });

  let publicList = await Downloads.getList(Downloads.PUBLIC);
  registerCleanupFunction(async () => {
    await publicList.removeFinished();
  });

  let downloadFinishedPromise = downloadHadFinished(publicList);

  let loadingTab = await BrowserTestUtils.openNewForegroundTab({
    gBrowser,
    opening: TEST_PATH + "empty_pdf_file.pdf",
    waitForLoad: false,
    waitForStateStop: true,
  });

  info("Downloading had finished");
  let download = await downloadFinishedPromise;

  info("Waiting until DownloadIntegration.launchFile is called");
  const launchedFile = await waitForLaunchFileCalled;

  DownloadIntegration.launchFile = oldLaunchFile;
  is(launchedFile.path, download.target.path, "Launched the downloaded file");

  await removeTheFile(download);

  BrowserTestUtils.removeTab(loadingTab);

  gBrowser.removeCurrentTab();
});
