/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

// Stores the actor that has the active popup, used by formfill
let currentActor = null;

let autoCompleteListeners = new Set();

function compareContext(message) {
  if (
    !currentActor ||
    (currentActor.browsingContext != message.data.browsingContext &&
      currentActor.browsingContext.top != message.data.browsingContext)
  ) {
    return false;
  }

  return true;
}

// These are two synchronous messages sent by the child.
// The browsingContext within the message data is either the one that has
// the active autocomplete popup or the top-level of the one that has
// the active autocomplete popup.
Services.ppmm.addMessageListener("AutoComplete:GetSelectedIndex", message => {
  if (compareContext(message)) {
    let actor = currentActor;
    if (actor && actor.openedPopup) {
      return actor.openedPopup.selectedIndex;
    }
  }

  return -1;
});

Services.ppmm.addMessageListener("AutoComplete:SelectBy", message => {
  if (compareContext(message)) {
    let actor = currentActor;
    if (actor && actor.openedPopup) {
      actor.openedPopup.selectBy(message.data.reverse, message.data.page);
    }
  }
});

Services.ppmm.addMessageListener(
  "AutoComplete:NavigateSecondaryAction",
  message => {
    if (compareContext(message)) {
      let actor = currentActor;
      if (actor && actor.openedPopup) {
        return actor.openedPopup.navigateSecondaryAction(message.data.reverse);
      }
    }

    return false;
  }
);

Services.ppmm.addMessageListener(
  "AutoComplete:MaybeActivateSecondaryAction",
  message => {
    if (compareContext(message)) {
      let actor = currentActor;
      if (actor && actor.openedPopup) {
        return actor.openedPopup.maybeActivateSecondaryAction();
      }
    }

    return false;
  }
);

Services.ppmm.addMessageListener(
  "AutoComplete:MaybeLeaveSecondaryAction",
  message => {
    if (compareContext(message)) {
      let actor = currentActor;
      if (actor && actor.openedPopup) {
        return actor.openedPopup.maybeLeaveSecondaryAction();
      }
    }

    return false;
  }
);

// AutoCompleteResultView is an abstraction around a list of results.
// It implements enough of nsIAutoCompleteController and
// nsIAutoCompleteInput to make the richlistbox popup work. Since only
// one autocomplete popup should be open at a time, this is a singleton.
var AutoCompleteResultView = {
  // nsISupports
  QueryInterface: ChromeUtils.generateQI([
    "nsIAutoCompleteController",
    "nsIAutoCompleteInput",
  ]),

  // Private variables
  results: [],

  // The AutoCompleteParent currently showing results or null otherwise.
  currentActor: null,

  // nsIAutoCompleteController
  get matchCount() {
    return this.results.length;
  },

  getValueAt(index) {
    return this.results[index].value;
  },

  getFinalCompleteValueAt(index) {
    return this.results[index].value;
  },

  getLabelAt(index) {
    return this.results[index].label;
  },

  getCommentAt(index) {
    return this.results[index].comment;
  },

  getStyleAt(index) {
    return this.results[index].style;
  },

  getImageAt(index) {
    return this.results[index].image;
  },

  handleEnter(aIsPopupSelection) {
    if (this.currentActor) {
      this.currentActor.handleEnter(aIsPopupSelection);
    }
  },

  stopSearch() {},

  searchString: "",

  // nsIAutoCompleteInput
  get controller() {
    return this;
  },

  get popup() {
    return null;
  },

  _focus() {
    if (this.currentActor) {
      this.currentActor.requestFocus();
    }
  },

  // Internal JS-only API
  clearResults() {
    this.currentActor = null;
    this.results = [];
  },

  setResults(actor, results) {
    this.currentActor = actor;
    this.results = results;
  },
};

export class AutoCompleteParent extends JSWindowActorParent {
  /**
   * Identifies the current dropdown open, so that its close can be correlated
   * with it in telemetry.
   *
   * @type {?string}
   */
  #dropdownFlowId = null;

  /**
   * The saved record type shown in the current dropdown, if any.
   *
   * @type {?string}
   */
  #dropdownRecordType = null;

  /**
   * Why the current dropdown is closing; null means it was dismissed.
   *
   * @type {?string}
   */
  #dropdownCloseReason = null;

  didDestroy() {
    if (this.openedPopup) {
      // Usually nsFormFillController's pagehide handling closes the popup
      // via the generic path before the actor is torn down. Record any
      // remaining open popup as leaving the page.
      this.#dropdownCloseReason = "left_page";
      this.openedPopup.closePopup();
    }
  }

  static getCurrentActor() {
    return currentActor;
  }

  static addPopupStateListener(listener) {
    autoCompleteListeners.add(listener);
  }

  static removePopupStateListener(listener) {
    autoCompleteListeners.delete(listener);
  }

  handleEvent(evt) {
    // Popups nested inside the panel (such as a row's secondary action menu)
    // bubble their own popup events up to it, so only react to the panel's.
    if (evt.target != this.openedPopup) {
      return;
    }

    switch (evt.type) {
      case "popupshowing": {
        this.sendAsyncMessage("AutoComplete:PopupOpened", {});
        break;
      }

      case "popuphidden": {
        let selectedIndex = this.openedPopup.selectedIndex;
        let selectedRowComment =
          selectedIndex != -1
            ? AutoCompleteResultView.getCommentAt(selectedIndex)
            : "";
        let selectedRowStyle =
          selectedIndex != -1
            ? AutoCompleteResultView.getStyleAt(selectedIndex)
            : "";

        this.sendAsyncMessage("AutoComplete:PopupClosed", {
          selectedRowComment,
          selectedRowStyle,
        });
        AutoCompleteResultView.clearResults();
        // adjustHeight clears the height from the popup so that
        // we don't have a big shrink effect if we closed with a
        // large list, and then open on a small one.
        this.openedPopup.adjustHeight();

        if (this.#dropdownRecordType) {
          Glean.autocomplete.dropdownClosed.record({
            record_type: this.#dropdownRecordType,
            close_reason: this.#dropdownCloseReason ?? "dismissed",
            flow_id: this.#dropdownFlowId ?? "",
          });
        }
        this.#dropdownRecordType = null;
        this.#dropdownCloseReason = null;
        this.#dropdownFlowId = null;

        this.openedPopup = null;
        currentActor = null;
        evt.target.removeEventListener("popuphidden", this);
        evt.target.removeEventListener("popupshowing", this);
        break;
      }
    }
  }

  showPopupWithResults({
    rect,
    dir,
    isDarkBackground,
    results,
    selectedIndex,
  }) {
    if (!results.length || this.openedPopup) {
      // We shouldn't ever be showing an empty popup, and if we
      // already have a popup open, the old one needs to close before
      // we consider opening a new one.
      return;
    }

    if (!this.browsingContext.canOpenModalPicker) {
      return;
    }

    let browser = this.browsingContext.top.embedderElement;

    let tabbrowser = browser.getTabBrowser();
    if (tabbrowser && tabbrowser.selectedBrowser != browser) {
      // Overly cautious check, because AsyncTabSwitcher might delay
      // deactivating our browser.
      return;
    }

    // Non-empty result styles
    let resultStyles = new Set(results.map(r => r.style).filter(r => !!r));
    currentActor = this;
    this.openedPopup = browser.autoCompletePopup;
    // the layout varies according to different result type
    this.openedPopup.setAttribute("resultstyles", [...resultStyles].join(" "));
    this.openedPopup.hidden = false;
    this.openedPopup.style.direction = dir;
    this.openedPopup.style.colorScheme = isDarkBackground ? "dark" : "light";

    AutoCompleteResultView.setResults(this, results);

    this.openedPopup.view = AutoCompleteResultView;

    // Reset fields that were set from the last time the search popup was open
    this.openedPopup.mInput = AutoCompleteResultView;
    browser.constrainPopup(this.openedPopup);
    this.openedPopup.addEventListener("popuphidden", this);
    this.openedPopup.addEventListener("popupshowing", this);
    this.openedPopup.openPopupAtScreenRect(
      "after_start",
      rect.left,
      rect.top,
      rect.width,
      rect.height,
      false,
      false
    );
    this.openedPopup.invalidate();
    this.openedPopup.selectedIndex = selectedIndex;
    this.#recordDropdownShown(results);
  }

  /**
   * @param {object[]} results - Non-empty array of autocomplete results.
   */
  #recordDropdownShown(results) {
    this.#dropdownCloseReason = null;
    this.#dropdownFlowId = Services.uuid.generateUUID().toString();

    const recordType = results.some(result => result.style == "fromhistory")
      ? "formhistory"
      : null;
    this.#dropdownRecordType = recordType;
    if (recordType) {
      Glean.autocomplete.dropdownShown.record({
        record_type: recordType,
        flow_id: this.#dropdownFlowId,
      });
    }
  }

  invalidate(results) {
    if (!this.openedPopup) {
      return;
    }

    if (!results.length) {
      // Only set the fallback reason if a secondary action (handled in
      // selectAutoCompleteEntry) hasn't already explained this close, e.g.
      // deleting the last entry empties the dropdown via this same path.
      if (!this.#dropdownCloseReason) {
        this.#dropdownCloseReason = "typed_through";
      }
      this.closePopup();
    } else {
      AutoCompleteResultView.setResults(this, results);
      this.openedPopup.invalidate();
    }
  }

  closePopup() {
    if (this.openedPopup) {
      // Note that hidePopup() closes the popup immediately,
      // so popuphiding or popuphidden events will be fired
      // and handled during this call.
      this.openedPopup.hidePopup();
    }
  }

  async receiveMessage(message) {
    let browser = this.browsingContext.top.embedderElement;

    if (!browser || !browser.autoCompletePopup) {
      // If there is no browser or popup, just make sure that the popup has been closed.
      if (this.openedPopup) {
        this.openedPopup.closePopup();
      }

      // Returning false to pacify ESLint, but this return value is
      // ignored by the messaging infrastructure.
      return false;
    }

    switch (message.name) {
      // This is called when an autocomplete entry is selected by the users.
      // In the current design, when a selection is triggered from the parent
      // process (ex, select by mouse click), we still first send the "HandleEnter"
      // message to the child and then child send the "SelectEntry" message back
      // to the parent to indicate that an autocomplete entry is selected.
      case "AutoComplete:SelectEntry": {
        if (this.openedPopup) {
          this.selectAutoCompleteEntry();
        }
        break;
      }

      case "AutoComplete:SetSelectedIndex": {
        let { index } = message.data;
        if (this.openedPopup) {
          this.openedPopup.selectedIndex = index;
        }
        break;
      }

      case "AutoComplete:MaybeOpenPopup": {
        let { results, rect, dir, isDarkBackground, selectedIndex } =
          message.data;
        this.showPopupWithResults({
          results,
          rect,
          dir,
          isDarkBackground,
          selectedIndex,
        });
        this.notifyListeners();

        break;
      }

      case "AutoComplete:Invalidate": {
        let { results } = message.data;
        this.invalidate(results);
        break;
      }

      case "AutoComplete:ClosePopup": {
        this.closePopup();
        break;
      }

      case "AutoComplete:StartSearch": {
        const { searchString, options } = message.data;
        return this.browsingContext.currentWindowGlobal
          .getActor("FormHistory")
          .searchAutoCompleteEntries(searchString, options);
      }
    }
    // Returning false to pacify ESLint, but this return value is
    // ignored by the messaging infrastructure.
    return false;
  }

  notifyListeners() {
    let window = this.browsingContext.top.embedderElement.documentGlobal;
    for (let listener of autoCompleteListeners) {
      try {
        listener(window);
      } catch (ex) {
        console.error(ex);
      }
    }
  }

  /**
   * Despite its name, this handleEnter is only called when the user clicks on
   * one of the items in the popup since the popup is rendered in the parent process.
   * The real controller's handleEnter is called directly in the content process
   * for other methods of completing a selection (e.g. using the tab or enter
   * keys) since the field with focus is in that process.
   *
   * @param {boolean} aIsPopupSelection
   */
  handleEnter(aIsPopupSelection) {
    if (this.openedPopup) {
      this.sendAsyncMessage("AutoComplete:HandleEnter", {
        selectedIndex: this.openedPopup.selectedIndex,
        isPopupSelection: aIsPopupSelection,
      });
    }
  }

  #getActorForMessage(message) {
    const name = message.startsWith("FormHistory:") ? "FormHistory" : undefined;
    return this.browsingContext.currentWindowGlobal.getActor(name);
  }

  /**
   * Dispatch a selected entry or its delete action to FormHistory.
   *
   * @param {boolean} secondary Whether to dispatch the entry's delete action.
   */
  selectAutoCompleteEntry(secondary = false) {
    const selectedIndex = this.openedPopup?.selectedIndex;
    const result = AutoCompleteResultView.results[selectedIndex];
    if (!result) {
      return;
    }
    if (secondary) {
      // A secondary action (e.g. deleting the last entry) can empty the
      // dropdown and close it via invalidate(), which would otherwise
      // default that close to "typed_through". Mark it dismissed instead,
      // since the user didn't pick a suggestion or keep typing.
      this.#dropdownCloseReason = "dismissed";
    } else {
      this.#dropdownCloseReason = "selected";
    }

    const parsedComment = JSON.parse(result.comment || "{}");
    let entry;
    if (!secondary) {
      entry = parsedComment;
    } else {
      entry = parsedComment.secondaryAction ?? {};

      const recordType = result.style == "fromhistory" ? "formhistory" : null;
      if (recordType && entry.type) {
        Glean.autocomplete.recordInteraction.record({
          record_type: recordType,
          interaction_type: entry.type,
          flow_id: this.#dropdownFlowId ?? "",
        });
      }
    }

    const { fillMessageName, fillMessageData } = entry;
    if (!fillMessageName) {
      return;
    }

    const actor = this.#getActorForMessage(fillMessageName);
    actor?.onAutoCompleteEntrySelected?.(fillMessageName, fillMessageData);
  }

  /**
   * Sends a message to the browser that is requesting the input
   * that the open popup should be focused.
   */
  requestFocus() {
    // Bug 1582722 - See the response in AutoCompleteChild.sys.mjs for why this
    // disabled.
    /*
    if (this.openedPopup) {
      this.sendAsyncMessage("AutoComplete:Focus");
    }
    */
  }
}
