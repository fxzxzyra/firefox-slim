/* Any copyright is dedicated to the Public Domain.
 * http://creativecommons.org/publicdomain/zero/1.0/ */

"use strict";

/**
 * Bug 2036014 - search must highlight the radio group legend through
 * both the radio group and fieldset shadow roots.
 */
add_task(async function highlight_handle_new_file_types_legend() {
  await openPreferencesViaOpenPreferencesAPI("downloads", { leaveOpen: true });

  let doc = gBrowser.contentDocument;
  let win = gBrowser.contentWindow;
  await doc.l10n.ready;

  const group = doc.getElementById("handleNewFileTypes");
  await group.updateComplete;
  const fieldset = group.shadowRoot.querySelector("moz-fieldset");
  await fieldset.updateComplete;
  const legend = fieldset.shadowRoot.querySelector("legend");
  await runSearchInput(fieldset.label.trim().toLowerCase());

  ok(
    !group.classList.contains("visually-hidden") && !group.hidden,
    "moz-radio-group is visible in the search results"
  );

  let controller = win.docShell
    .QueryInterface(Ci.nsIInterfaceRequestor)
    .getInterface(Ci.nsISelectionDisplay)
    .QueryInterface(Ci.nsISelectionController);
  let findSelection = controller.getSelection(
    Ci.nsISelectionController.SELECTION_FIND
  );

  let legendHighlighted = false;
  for (let i = 0; i < findSelection.rangeCount; i++) {
    let range = findSelection.getRangeAt(i);
    if (legend.contains(range.startContainer)) {
      legendHighlighted = true;
      break;
    }
  }
  ok(
    legendHighlighted,
    "The legend text inside the nested shadow DOM is part of the find-highlight selection"
  );

  BrowserTestUtils.removeTab(gBrowser.selectedTab);
});
