// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at http://mozilla.org/MPL/2.0/.

export class FindBarContent {
  constructor(actor) {
    this.actor = actor;

    this.isQuickFind = false;
    this.inPassThrough = false;
    this.hasQuickFindTimeout = false;

    this.addedEventListener = false;
  }

  start() {
    this.inPassThrough = true;
  }

  startQuickFind(event) {
    if (!this.addedEventListener) {
      this.addedEventListener = true;
      this.actor.document.defaultView.addEventListener("mouseup", this, {
        mozSystemGroup: true,
      });
    }

    // A mouseup can arrive before the parent sends its first state update.
    this.isQuickFind = true;
    this.passKeyToParent(event);
  }

  updateState(data) {
    this.isQuickFind = data.isQuickFind;
    this.hasQuickFindTimeout = data.hasQuickFindTimeout;
    if (data.isOpenAndFocused) {
      this.inPassThrough = false;
    }
  }

  handleEvent(event) {
    if (event.type == "mouseup" && this.isQuickFind) {
      this.actor.sendAsyncMessage("Findbar:Mouseup", {});
    }
  }

  onKeypress(event) {
    if (
      this.inPassThrough ||
      (this.isQuickFind && this.hasQuickFindTimeout && event.charCode)
    ) {
      this.passKeyToParent(event);
    }
  }

  passKeyToParent(event) {
    event.preventDefault();
    this.actor.sendAsyncMessage("Findbar:Keypress", {
      cancelable: event.cancelable,
      ctrlKey: event.ctrlKey,
      altKey: event.altKey,
      shiftKey: event.shiftKey,
      metaKey: event.metaKey,
      keyCode: event.keyCode,
      charCode: event.charCode,
    });
  }
}
