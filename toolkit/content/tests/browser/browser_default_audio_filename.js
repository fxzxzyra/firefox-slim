/* Any copyright is dedicated to the Public Domain.
   http://creativecommons.org/publicdomain/zero/1.0/ */

add_task(async function test_audio_filename() {
  const url = await fetch(getRootDirectory(gTestPath) + "audio_file.txt").then(
    response => response.text()
  );
  await BrowserTestUtils.withNewTab({ gBrowser, url }, async browser => {
    const fallback = getMIMEService().validateFileNameForSaving("", "", 0);
    const mediaName = await getSuggestedSaveName(
      browser,
      "video",
      "context-saveaudio"
    );
    const pageName = await getSuggestedSaveName(browser);
    ok(mediaName.startsWith(fallback), "Save Audio As uses the default name");
    ok(
      pageName.startsWith(fallback),
      "Save Page As uses the default audio name"
    );
  });
});
