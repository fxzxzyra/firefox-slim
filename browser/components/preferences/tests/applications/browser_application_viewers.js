/* Any copyright is dedicated to the Public Domain.
   http://creativecommons.org/publicdomain/zero/1.0/ */

const HandlerService = Cc[
  "@mozilla.org/uriloader/handler-service;1"
].getService(Ci.nsIHandlerService);

const MIMEService = Cc["@mozilla.org/mime;1"].getService(Ci.nsIMIMEService);

// This test checks that application/xml has the handle internally option.
add_task(async function applicationXmlHandleInternally() {
  const mimeInfo = MIMEService.getFromTypeAndExtension(
    "application/xml",
    "xml"
  );
  HandlerService.store(mimeInfo);
  registerCleanupFunction(() => {
    HandlerService.remove(mimeInfo);
  });

  let appHandlerInitialized = TestUtils.topicObserved("app-handler-loaded");

  await openPreferencesViaOpenPreferencesAPI("downloads", { leaveOpen: true });

  await appHandlerInitialized;

  let win = gBrowser.selectedBrowser.contentWindow;

  let container = win.document.getElementById("applicationsHandlersView");

  // First, find the application/xml item.
  let xmlItem = container.querySelector("moz-box-item[type='application/xml']");
  Assert.ok(xmlItem, "application/xml is present in handlersView");
  if (xmlItem) {
    xmlItem.scrollIntoView({ block: "center" });
    let list = xmlItem.querySelector(".actionsMenu");

    let handleInternallyItem = list.querySelector(
      `moz-option[action='${Ci.nsIHandlerInfo.handleInternally}']`
    );

    ok(!!handleInternallyItem, "handle internally is present");
    list.value = handleInternallyItem.value;
    list.dispatchEvent(new CustomEvent("change"));
    await list.updateComplete;
    const savedInfo = MIMEService.getFromTypeAndExtension(
      "application/xml",
      "xml"
    );
    is(
      savedInfo.preferredAction,
      Ci.nsIHandlerInfo.handleInternally,
      "XML internal viewing remains selectable"
    );
    ok(
      !savedInfo.alwaysAskBeforeHandling,
      "Selecting internal viewing saves the handling choice"
    );
  }

  gBrowser.removeCurrentTab();
});

add_task(async function pdfUsesExternalApplicationSettings() {
  const mimeInfo = MIMEService.getFromTypeAndExtension(
    "application/pdf",
    "pdf"
  );
  const originalAction = mimeInfo.preferredAction;
  const originalAlwaysAsk = mimeInfo.alwaysAskBeforeHandling;
  registerCleanupFunction(() => {
    const info = MIMEService.getFromTypeAndExtension("application/pdf", "pdf");
    info.preferredAction = originalAction;
    info.alwaysAskBeforeHandling = originalAlwaysAsk;
    HandlerService.store(info);
  });
  mimeInfo.preferredAction = Ci.nsIHandlerInfo.handleInternally;
  mimeInfo.alwaysAskBeforeHandling = false;
  HandlerService.store(mimeInfo);

  const initialized = TestUtils.topicObserved("app-handler-loaded");
  await openPreferencesViaOpenPreferencesAPI("downloads", { leaveOpen: true });
  await initialized;
  const tab = gBrowser.selectedTab;
  try {
    const win = tab.linkedBrowser.contentWindow;
    const item = win.document.querySelector(
      "moz-box-item[type='application/pdf']"
    );
    ok(item, "PDF application settings remain available");
    const menu = item.querySelector(".actionsMenu");
    ok(
      !menu.querySelector(
        `moz-option[action='${Ci.nsIHandlerInfo.handleInternally}']`
      ),
      "PDF has no internal viewer action"
    );
    const selected = menu.querySelector(`moz-option[value='${menu.value}']`);
    is(
      Number(selected.getAttribute("action")),
      Ci.nsIHandlerInfo.alwaysAsk,
      "An unavailable internal action is shown as asking the user"
    );

    const save = menu.querySelector(
      `moz-option[action='${Ci.nsIHandlerInfo.saveToDisk}']`
    );
    ok(save, "Saving PDF files remains available");
    menu.value = save.value;
    menu.dispatchEvent(new CustomEvent("change"));
    await menu.updateComplete;
    const savedInfo = MIMEService.getFromTypeAndExtension(
      "application/pdf",
      "pdf"
    );
    is(
      savedInfo.preferredAction,
      Ci.nsIHandlerInfo.saveToDisk,
      "The external PDF handling choice is persisted"
    );
    ok(
      !savedInfo.alwaysAskBeforeHandling,
      "Saving PDF files does not force a prompt"
    );
  } finally {
    BrowserTestUtils.removeTab(tab);
  }
});
