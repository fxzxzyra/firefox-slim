/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

/** Asynchronous service requests use conservative TLS settings on HTTP channels. */
export class ServiceRequest extends XMLHttpRequest {
  open(method, url) {
    super.open(method, url);

    const channel = super.channel;
    if (channel instanceof Ci.nsIHttpChannelInternal) {
      channel.QueryInterface(Ci.nsIHttpChannelInternal).beConservative = true;
    }
  }
}
