/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

"use strict";

add_task(async function test() {
  info("Test that the profiler popup recording can be discarded.");
  await setProfilerFrontendUrl(
    "https://example.com",
    "/browser/devtools/client/performance-new/test/browser/fake-frontend.html"
  );
  await makeSureProfilerPopupIsEnabled();
  await withPopupOpen(window, async () => {
    {
      const button = await getProfilerButton(document, "startRecording");
      info("Click the button to start recording.");
      button.click();
    }

    {
      const button = await getProfilerButton(document, "stopAndDiscard");
      info("Click the button to discard the recording.");
      button.click();
    }

    await getProfilerButton(document, "startRecording");
    ok(!Services.profiler.IsActive(), "Discarding stops the recording");
  });
});
