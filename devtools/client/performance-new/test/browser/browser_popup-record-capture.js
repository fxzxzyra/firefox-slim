/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

"use strict";

add_task(async function test() {
  info(
    "Test that the profiler pop-up works end to end with profile recording and " +
      "capture using the mouse and hitting buttons."
  );
  await setProfilerFrontendUrl(
    "https://example.com",
    "/browser/devtools/client/performance-new/test/browser/fake-frontend.html"
  );
  await makeSureProfilerPopupIsEnabled();
  await openPopupAndEnsureCloses(window, async () => {
    {
      const button = await getProfilerButton(document, "startRecording");
      info("Click the button to start recording.");
      button.click();
    }

    {
      const button = await getProfilerButton(document, "stopAndCapture");
      info("Click the button to capture the recording.");
      button.click();
    }

    info(
      "If the profiler successfully injects a profile into the page, then the " +
        "fake frontend will rename the title of the page."
    );

    await checkTabLoadedProfile();
  });
});
