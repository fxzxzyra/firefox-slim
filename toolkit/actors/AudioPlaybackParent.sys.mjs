/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

export class AudioPlaybackParent extends JSWindowActorParent {
  #blocked = false;

  receiveMessage({ name, data }) {
    if (name != "AudioPlayback:Blocked" || typeof data != "boolean") {
      return;
    }
    const browser = this.browsingContext.top.embedderElement;
    if (browser) {
      this.#blocked = data;
      browser.setActiveMediaBlocked(data);
    }
  }

  didDestroy() {
    if (this.#blocked) {
      this.browsingContext.top.embedderElement?.setActiveMediaBlocked(false);
    }
  }
}
