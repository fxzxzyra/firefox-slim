/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

import { WebChannelBroker } from "resource://gre/modules/WebChannel.sys.mjs";

// Note: ERRNO 1 deprecated and unused.
// We used to err for cases where the child did not send a principal,
// but now we infer it from the actor.
const ERRNO_NO_SUCH_CHANNEL = 2;

export class WebChannelParent extends JSWindowActorParent {
  receiveMessage(msg) {
    const { contentData, eventTarget } = msg.data;
    if (typeof contentData != "string") {
      return;
    }

    let data;
    try {
      data = JSON.parse(contentData);
    } catch {
      console.error("Failed to parse WebChannel data as a JSON object");
      return;
    }
    if (!data?.id) {
      console.error("WebChannel channel id missing");
      return;
    }

    const principal = this.manager.documentPrincipal;
    const delivered = WebChannelBroker.tryToDeliver(data, {
      browsingContext: this.browsingContext,
      browser: this.browsingContext.top.embedderElement,
      eventTarget,
      principal,
      remoteType: this.manager.remoteType,
    });
    if (!delivered && this.manager.isCurrentGlobal) {
      this.sendAsyncMessage("WebChannelMessageToContent", {
        id: data.id,
        message: { errno: ERRNO_NO_SUCH_CHANNEL, error: "No Such Channel" },
        eventTarget,
        principal,
      });
    }
  }
}
