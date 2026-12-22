/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

/* eslint no-unused-vars: ["error", {args: "none"}] */

export class AutoCompleteChild extends JSWindowActorChild {
  constructor() {
    super();

    this._input = null;
    this._popupOpen = false;
    this._secondaryActionFocused = false;
  }

  receiveMessage(message) {
    switch (message.name) {
      case "AutoComplete:HandleEnter": {
        this.selectedIndex = message.data.selectedIndex;

        let controller = Cc[
          "@mozilla.org/autocomplete/controller;1"
        ].getService(Ci.nsIAutoCompleteController);
        controller.handleEnter(message.data.isPopupSelection);
        break;
      }

      case "AutoComplete:PopupClosed": {
        this._popupOpen = false;
        this._secondaryActionFocused = false;
        break;
      }

      case "AutoComplete:PopupOpened": {
        this._popupOpen = true;
        this._secondaryActionFocused = false;
        break;
      }

      case "AutoComplete:Focus": {
        // XXX See bug 1582722
        // Before bug 1573836, the messages here didn't match
        // ("AutoComplete:Focus" versus "AutoComplete:RequestFocus")
        // so this was never called. However this._input is actually a
        // nsIAutoCompleteInput, which doesn't have a focus() method, so it
        // wouldn't have worked anyway. So for now, I have just disabled this.
        /*
        if (this._input) {
          this._input.focus();
        }
        */
        break;
      }
    }
  }

  get input() {
    return this._input;
  }

  set selectedIndex(index) {
    this.sendAsyncMessage("AutoComplete:SetSelectedIndex", { index });
  }

  get selectedIndex() {
    // selectedIndex getter must be synchronous because we need the
    // correct value when the controller is in controller::HandleEnter.
    // We can't easily just let the parent inform us the new value every
    // time it changes because not every action that can change the
    // selectedIndex is trivial to catch (e.g. moving the mouse over the
    // list).
    let selectedIndexResult = Services.cpmm.sendSyncMessage(
      "AutoComplete:GetSelectedIndex",
      {
        browsingContext: this.browsingContext,
      }
    );

    if (
      selectedIndexResult.length != 1 ||
      !Number.isInteger(selectedIndexResult[0])
    ) {
      throw new Error("Invalid autocomplete selectedIndex");
    }
    return selectedIndexResult[0];
  }

  get popupOpen() {
    return this._popupOpen;
  }

  openAutocompletePopup(input, element) {
    if (this._popupOpen || !input || !element?.isConnected) {
      return;
    }

    let window = element.documentGlobal;
    let rect = window.windowUtils.getElementBoundingScreenRect(element);
    let dir = window.getComputedStyle(element).direction;
    let isDarkBackground = ChromeUtils.isDarkBackground(element);
    let results = this.getResultsFromController(input);

    // If the input element isn't focused, we select the first item by default
    // for accessibility reason.
    let selectedIndex = Services.focus.focusedElement == element ? -1 : 0;

    this.sendAsyncMessage("AutoComplete:MaybeOpenPopup", {
      results,
      rect,
      dir,
      isDarkBackground,
      selectedIndex,
    });

    this._input = input;
  }

  closePopup() {
    // We set this here instead of just waiting for the
    // PopupClosed message to do it so that we don't end
    // up in a state where the content thinks that a popup
    // is open when it isn't (or soon won't be).
    this._popupOpen = false;
    this.sendAsyncMessage("AutoComplete:ClosePopup", {});
  }

  invalidate() {
    if (this._popupOpen) {
      let results = this.getResultsFromController(this._input);
      this.sendAsyncMessage("AutoComplete:Invalidate", { results });
    }
  }

  selectBy(reverse, page) {
    this._secondaryActionFocused = false;
    Services.cpmm.sendSyncMessage("AutoComplete:SelectBy", {
      browsingContext: this.browsingContext,
      reverse,
      page,
    });
  }

  getResultsFromController(inputField) {
    let results = [];

    if (!inputField) {
      return results;
    }

    let controller = inputField.controller;
    if (!(controller instanceof Ci.nsIAutoCompleteController)) {
      return results;
    }

    for (let i = 0; i < controller.matchCount; ++i) {
      let result = {};
      result.value = controller.getValueAt(i);
      result.label = controller.getLabelAt(i);
      result.comment = controller.getCommentAt(i);
      result.style = controller.getStyleAt(i);
      result.image = controller.getImageAt(i);
      results.push(result);
    }

    return results;
  }

  // Record the current ongoing search request. This is used by stopSearch
  // to prevent notifying the autocomplete controller after receiving search request
  // results that were issued prior to the call to stop the search.
  #ongoingSearches = new Set();

  async startSearch(searchString, input, listener) {
    const formHistory =
      input.documentGlobal.windowGlobalChild.getActor("FormHistory");
    let records;
    if (formHistory.shouldSearchForAutoComplete(input)) {
      const promise = this.sendQuery("AutoComplete:StartSearch", {
        searchString,
        options: formHistory.getAutoCompleteSearchOption(input),
      });
      this.#ongoingSearches.add(promise);
      records = await promise.catch(() => null);
      if (!this.#ongoingSearches.delete(promise)) {
        return;
      }
    }

    listener.onSearchCompletion(
      formHistory.searchResultToAutoCompleteResult(searchString, input, records)
    );
  }

  stopSearch() {
    this.#ongoingSearches.clear();
  }

  selectEntry() {
    // we don't need to pass the selected index to the parent process because
    // the selected index is maintained in the parent.
    this.sendAsyncMessage("AutoComplete:SelectEntry");
  }

  navigateSecondaryAction(reverse) {
    let result = Services.cpmm.sendSyncMessage(
      "AutoComplete:NavigateSecondaryAction",
      {
        browsingContext: this.browsingContext,
        reverse,
      }
    );
    let consumed = result.length == 1 && result[0];
    this._secondaryActionFocused = !reverse && consumed;
    return consumed;
  }

  maybeActivateSecondaryAction() {
    if (!this._secondaryActionFocused) {
      return false;
    }
    let result = Services.cpmm.sendSyncMessage(
      "AutoComplete:MaybeActivateSecondaryAction",
      {
        browsingContext: this.browsingContext,
      }
    );
    this._secondaryActionFocused = false;
    return result.length == 1 && result[0];
  }

  maybeLeaveSecondaryAction() {
    if (!this._secondaryActionFocused) {
      return false;
    }
    let result = Services.cpmm.sendSyncMessage(
      "AutoComplete:MaybeLeaveSecondaryAction",
      {
        browsingContext: this.browsingContext,
      }
    );
    this._secondaryActionFocused = false;
    return result.length == 1 && result[0];
  }
}

AutoCompleteChild.prototype.QueryInterface = ChromeUtils.generateQI([
  "nsIAutoCompletePopup",
]);
