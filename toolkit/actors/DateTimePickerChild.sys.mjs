/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

export class DateTimePickerChild extends JSWindowActorChild {
  /** @type {HTMLInputElement} */
  #inputElement = null;
  #inputType = "";
  /** @type {AbortController} */
  #abortController;

  /**
   * Cleanup function called when picker is closed.
   */
  close() {
    this.#abortController.abort();
    const input = this.#inputElement;
    const type = this.#inputType;
    this.#inputElement = null;
    this.#inputType = "";
    // A type change replaces the widget before the old panel closes.
    if (input.type === type) {
      let dateTimeBoxElement = input.dateTimeBoxElement;
      if (!dateTimeBoxElement) {
        return;
      }

      // dateTimeBoxElement is within UA Widget Shadow DOM.
      // An event dispatch to it can't be accessed by document.
      let win = input.documentGlobal;
      dateTimeBoxElement.dispatchEvent(
        new win.CustomEvent("MozSetDateTimePickerState", { detail: false })
      );
    }
  }

  /**
   * Called after picker is opened to start listening for input box update
   * events.
   */
  addListeners(aElement) {
    this.#abortController = new AbortController();
    aElement.documentGlobal.addEventListener("pagehide", this, {
      signal: this.#abortController.signal,
    });
  }

  /**
   * Helper function that returns the rect of the element, which is the position
   * relative to the left/top of the content area.
   */
  getBoundingContentRect(aElement) {
    let win = aElement.documentGlobal;
    return win.windowUtils.getElementBoundingScreenRect(aElement);
  }

  /**
   * MessageListener
   */
  receiveMessage(aMessage) {
    if (!this.#inputElement) {
      return;
    }
    switch (aMessage.name) {
      case "InputPicker:Closed": {
        this.close();
        break;
      }
      case "InputPicker:ValueChanged": {
        if (this.#inputElement.type === this.#inputType) {
          this.#setPickerValue(aMessage, this.#inputElement);
        }
        break;
      }
    }
  }

  /**
   * nsIDOMEventListener, for chrome events sent by the input element and other
   * DOM events.
   */
  handleEvent(aEvent) {
    switch (aEvent.type) {
      case "MozOpenDateTimePicker": {
        if (
          !aEvent.originalTarget.documentGlobal.HTMLInputElement.isInstance(
            aEvent.originalTarget
          )
        ) {
          return;
        }

        if (this.#inputElement) {
          // This happens when we're trying to open a picker when another picker
          // is still open. We ignore this request to let the first picker
          // close gracefully.
          return;
        }

        /** @type {HTMLInputElement} */
        const inputElement = aEvent.originalTarget;
        const openPickerDetail = this.#preparePicker(inputElement);
        if (!openPickerDetail) {
          return;
        }

        this.#inputElement = inputElement;
        this.#inputType = inputElement.type;
        this.addListeners(inputElement);

        this.sendAsyncMessage("InputPicker:Open", {
          rect: this.getBoundingContentRect(inputElement),
          isDarkBackground: ChromeUtils.isDarkBackground(inputElement),
          type: inputElement.type,
          detail: openPickerDetail,
        });
        break;
      }
      case "MozCloseDateTimePicker": {
        if (aEvent.originalTarget !== this.#inputElement) {
          return;
        }
        this.sendAsyncMessage("InputPicker:Close", {});
        this.close();
        break;
      }
      case "pagehide": {
        if (this.#inputElement?.ownerDocument == aEvent.target) {
          this.sendAsyncMessage("InputPicker:Close", {});
          this.close();
        }
        break;
      }
      default:
        break;
    }
  }

  /**
   * Element updater function called when the picker value is changed.
   *
   * @param {ReceiveMessageArgument} aMessage
   * @param {HTMLInputElement} inputElement
   */
  #setPickerValue(aMessage, inputElement) {
    let dateTimeBoxElement = inputElement.dateTimeBoxElement;
    if (!dateTimeBoxElement) {
      return;
    }

    let win = inputElement.documentGlobal;

    // dateTimeBoxElement is within UA Widget Shadow DOM.
    // An event dispatch to it can't be accessed by document.
    dateTimeBoxElement.dispatchEvent(
      new win.CustomEvent("MozPickerValueChanged", {
        detail: Cu.cloneInto(aMessage.data, win),
      })
    );
  }

  /**
   * Picker initialization function called when opening the picker
   *
   * @param {HTMLInputElement} inputElement
   * @returns An argument object to pass to the picker panel, or undefined to stop.
   */
  #preparePicker(inputElement) {
    // Time picker is disabled when preffed off
    if (
      inputElement.type == "time" &&
      !Services.prefs.getBoolPref("dom.forms.datetime.timepicker")
    ) {
      return undefined;
    }

    let dateTimeBoxElement = inputElement.dateTimeBoxElement;
    if (!dateTimeBoxElement) {
      throw new Error("How do we get this event without a UA Widget?");
    }

    // dateTimeBoxElement is within UA Widget Shadow DOM.
    // An event dispatch to it can't be accessed by document, because
    // the event is not composed.
    let win = inputElement.documentGlobal;
    dateTimeBoxElement.dispatchEvent(
      new win.CustomEvent("MozSetDateTimePickerState", { detail: true })
    );

    let value = inputElement.getDateTimeInputBoxValue();
    return {
      // Pass partial value if it's available, otherwise pass input
      // element's value.
      value: Object.keys(value).length ? value : inputElement.value,
      min: inputElement.getMinimum(),
      max: inputElement.getMaximum(),
      step: inputElement.getStep(),
      stepBase: inputElement.getStepBase(),
    };
  }
}
