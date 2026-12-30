/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

export class AutoplayParent extends JSWindowActorParent {
  receiveMessage() {
    const browser = this.browsingContext.top.embedderElement;
    if (browser) {
      browser.dispatchEvent(
        new browser.documentGlobal.Event("GloballyAutoplayBlocked", {
          bubbles: true,
        })
      );
    }
  }
}
