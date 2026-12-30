/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

export class AudioPlaybackChild extends JSWindowActorChild {
  observe(subject, topic, data) {
    // MediaController handles audible state. Only forward delayed playback.
    if (
      topic == "audio-playback" &&
      (data == "activeMediaBlockStart" || data == "activeMediaBlockStop")
    ) {
      this.sendAsyncMessage(
        "AudioPlayback:Blocked",
        data == "activeMediaBlockStart"
      );
    }
  }
}
