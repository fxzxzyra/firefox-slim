/* Any copyright is dedicated to the Public Domain.
   http://creativecommons.org/publicdomain/zero/1.0/ */

const DATA_IMAGE_GIF_URL =
  "data:image/gif;base64,R0lGODlhEAAOALMAAOazToeHh0tLS/7LZv/0jvb29t/f3//Ub//ge8WSLf/rhf/3kdbW1mxsbP//mf///yH5BAAAAAAALAAAAAAQAA4AAARe8L1Ekyky67QZ1hLnjM5UUde0ECwLJoExKcppV0aCcGCmTIHEIUEqjgaORCMxIC6e0CcguWw6aFjsVMkkIr7g77ZKPJjPZqIyd7sJAgVGoEGv2xsBxqNgYPj/gAwXEQA7";

add_setup(async function () {
  await SpecialPowers.pushPrefEnv({
    set: [["test.wait300msAfterTabSwitch", true]],
  });
});

add_task(async function test_image_filename() {
  const url = DATA_IMAGE_GIF_URL;
  await BrowserTestUtils.withNewTab({ gBrowser, url }, async browser => {
    const fallback = getMIMEService().validateFileNameForSaving("", "", 0);
    const mediaName = await getSuggestedSaveName(
      browser,
      "img",
      "context-saveimage"
    );
    const pageName = await getSuggestedSaveName(browser);
    is(mediaName, fallback + ".gif", "Save Image As uses the default GIF name");
    is(pageName, fallback + ".gif", "Save Page As uses the default GIF name");
  });
});
