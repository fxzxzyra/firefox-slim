var gMimeSvc = Cc["@mozilla.org/mime;1"].getService(Ci.nsIMIMEService);
var gHandlerSvc = Cc["@mozilla.org/uriloader/handler-service;1"].getService(
  Ci.nsIHandlerService
);
const testItemType = "text/x-test-handler";

SimpleTest.requestCompleteLog();

const { MockFilePicker } = SpecialPowers;

function createHandlerExecutable() {
  let file = Services.dirsvc.get("TmpD", Ci.nsIFile);
  file.append("test-handler");
  file.createUnique(Ci.nsIFile.NORMAL_FILE_TYPE, 0o755);
  registerCleanupFunction(() => file.remove(false));
  return file;
}

add_task(async function changeNativeApplicationHandler() {
  let initialApp = Cc[
    "@mozilla.org/uriloader/local-handler-app;1"
  ].createInstance(Ci.nsILocalHandlerApp);
  initialApp.executable = createHandlerExecutable();
  initialApp.name = initialApp.executable.leafName;
  let initialInfo = gMimeSvc.getFromTypeAndExtension(testItemType, null);
  initialInfo.possibleApplicationHandlers.appendElement(initialApp);
  initialInfo.preferredApplicationHandler = initialApp;
  initialInfo.preferredAction = Ci.nsIHandlerInfo.useHelperApp;
  initialInfo.alwaysAskBeforeHandling = false;
  gHandlerSvc.store(initialInfo);

  MockFilePicker.init();
  registerCleanupFunction(() => MockFilePicker.cleanup());

  let appHandlerInitialized = TestUtils.topicObserved("app-handler-loaded");

  let prefs = await openPreferencesViaOpenPreferencesAPI("downloads", {
    leaveOpen: true,
  });

  is(prefs.selectedPane, "paneDownloads", "Downloads pane was selected");
  let win = gBrowser.selectedBrowser.contentWindow;

  await appHandlerInitialized;

  let container = win.document.getElementById("applicationsHandlersView");
  ok(container, "handlersView is present");

  let ourItem = container.querySelector(`moz-box-item[type="${testItemType}"]`);
  ok(ourItem, "at least one item is present");
  ourItem.scrollIntoView();

  let list = ourItem.querySelector(".actionsMenu");

  async function chooseFile(result, file) {
    MockFilePicker.returnValue = result;
    MockFilePicker.setFiles(file ? [file] : []);
    let pickerClosed = new Promise(resolve => {
      MockFilePicker.afterOpenCallback = resolve;
    });
    list.value = list.querySelector(".choose-app-item").value;
    list.dispatchEvent(new CustomEvent("change"));
    await pickerClosed;
    await list.updateComplete;
  }

  await chooseFile(MockFilePicker.returnCancel);
  let cancelledInfo = gMimeSvc.getFromTypeAndExtension(testItemType, null);
  ok(
    cancelledInfo.preferredApplicationHandler.equals(initialApp),
    "Cancelling keeps the preferred application"
  );
  is(
    cancelledInfo.preferredAction,
    Ci.nsIHandlerInfo.useHelperApp,
    "Cancelling keeps the handling action"
  );
  ok(
    list
      .querySelector(`moz-option[value="${list.value}"]`)
      .handlerApp.equals(initialApp),
    "Cancelling restores the selected application"
  );

  await chooseFile(
    MockFilePicker.returnOK,
    Services.dirsvc.get("XREExeF", Ci.nsIFile)
  );
  ok(
    gMimeSvc
      .getFromTypeAndExtension(testItemType, null)
      .preferredApplicationHandler.equals(initialApp),
    "Selecting the browser executable is rejected without changing the handler"
  );

  let executable = createHandlerExecutable();
  await chooseFile(MockFilePicker.returnOK, executable);
  let selectedApp = gMimeSvc.getFromTypeAndExtension(
    testItemType,
    null
  ).preferredApplicationHandler;
  ok(
    selectedApp.executable.equals(executable),
    "The native picker selection is persisted"
  );

  // Verify results are correct in mime service:
  let mimeInfo = gMimeSvc.getFromTypeAndExtension(testItemType, null);
  ok(
    mimeInfo.preferredApplicationHandler.equals(selectedApp),
    "App should be set as preferred."
  );

  const selectedAppItem = list.querySelector(
    `moz-option[value="${list.value}"]`
  );
  ok(
    selectedAppItem.handlerApp.equals(selectedApp),
    "Selected item matches app in dropdown"
  );

  // Now try to 'manage' this list:
  let dialogLoadedPromise = promiseLoadSubDialog(
    "chrome://browser/content/preferences/dialogs/applicationManager.xhtml"
  );

  let manageItem = list.querySelector(".manage-app-item");
  list.value = manageItem.value;
  list.dispatchEvent(new CustomEvent("change"));
  await list.updateComplete;

  let dialog = await dialogLoadedPromise;
  ok(dialog, "Dialog loaded the second time");

  let dialogDoc = dialog.document;
  let dialogElement = dialogDoc.getElementById("appManager");
  let dialogList = dialogDoc.getElementById("appList");
  let itemToRemove = dialogList.querySelector(
    'richlistitem > label[value="' + selectedApp.name + '"]'
  ).parentNode;
  dialogList.selectItem(itemToRemove);
  let itemsBefore = dialogList.children.length;
  dialogDoc.getElementById("remove").click();
  ok(!itemToRemove.parentNode, "Item got removed from DOM");
  is(dialogList.children.length, itemsBefore - 1, "Item got removed");

  let dialogClosePromise = BrowserTestUtils.waitForEvent(
    dialog,
    "dialogclosing"
  );
  dialogElement.acceptDialog();
  await dialogClosePromise;

  // Verify results are correct in mime service:
  mimeInfo = gMimeSvc.getFromTypeAndExtension(testItemType, null);
  ok(
    !mimeInfo.preferredApplicationHandler,
    "App should no longer be set as preferred."
  );
  const selectedItem = list.querySelector(`moz-option[value="${list.value}"]`);

  ok(!selectedItem.handlerApp, "No app should be visible as preferred item.");

  BrowserTestUtils.removeTab(gBrowser.selectedTab);
});

/**
 * Regression test for bug 2032690: to ensure the default application shows
 * the real default app's icon ({@link HandlerInfoWrapper.iconURLForSystemDefault}) rather than
 * the hard-coded generic placeholder. Test uses PDF application for use-case.
 */
add_task(async function systemDefaultIconUsesHandlerIconURL() {
  let appHandlerInitialized = TestUtils.topicObserved("app-handler-loaded");
  await openPreferencesViaOpenPreferencesAPI("downloads", { leaveOpen: true });
  await appHandlerInitialized;

  let win = gBrowser.selectedBrowser.contentWindow;
  let pdfItem = win.document.querySelector(
    "moz-box-item[type='application/pdf']"
  );
  let actionsMenu = pdfItem.querySelector(".actionsMenu");
  let useDefaultOption = actionsMenu.querySelector(
    `moz-option[action="${Ci.nsIHandlerInfo.useSystemDefault}"]`
  );

  if (!useDefaultOption) {
    info(
      "PDF has no OS default handler in this environment, so skipping icon assertion."
    );
    BrowserTestUtils.removeTab(gBrowser.selectedTab);
    return;
  }

  let iconsrc = useDefaultOption.getAttribute("iconsrc");
  ok(
    iconsrc?.startsWith("moz-icon:"),
    `iconsrc should resolve to an OS icon (moz-icon:), got '${iconsrc}'`
  );

  BrowserTestUtils.removeTab(gBrowser.selectedTab);
});

registerCleanupFunction(function () {
  let infoToModify = gMimeSvc.getFromTypeAndExtension(testItemType, null);
  gHandlerSvc.remove(infoToModify);
});
