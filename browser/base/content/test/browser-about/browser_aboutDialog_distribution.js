/* Any copyright is dedicated to the Public Domain.
 * http://creativecommons.org/publicdomain/zero/1.0/ */

"use strict";

async function waitForAboutDialog() {
  let loaded = BrowserTestUtils.waitForNewWindow({
    url: "chrome://browser/content/aboutDialog.xhtml",
  });
  openAboutDialog();
  return loaded;
}

add_task(async function test_distribution_info() {
  const defaults = Services.prefs.getDefaultBranch("distribution.");
  const id = "test-distribution-id";
  const version = "1.0";
  const previous = ["id", "version", "about"].map(key => [
    key,
    defaults.getStringPref(key, ""),
  ]);
  try {
    defaults.setStringPref("id", id);
    defaults.setStringPref("version", version);
    for (const about of ["", "About Text"]) {
      defaults.setStringPref("about", about);
      const dialog = await waitForAboutDialog();
      try {
        const identifier = dialog.document.getElementById("distributionId");
        const description = dialog.document.getElementById("distribution");
        Assert.equal(
          BrowserTestUtils.isVisible(identifier),
          !!about,
          "Only show the identifier with a description"
        );
        Assert.equal(
          BrowserTestUtils.isVisible(description),
          !!about,
          "Only show a supplied description"
        );
        if (about) {
          Assert.ok(
            identifier.value.includes(id),
            "The distribution is identified"
          );
          Assert.ok(
            identifier.value.includes(version),
            "The distribution version is shown"
          );
          Assert.equal(
            description.value,
            about,
            "The supplied description is shown"
          );
        } else {
          Assert.equal(
            identifier.value,
            "",
            "Attribution alone does not populate the identifier"
          );
        }
      } finally {
        await BrowserTestUtils.closeWindow(dialog);
      }
    }
  } finally {
    // Default preferences cannot be removed individually.
    for (const [key, value] of previous) {
      defaults.setStringPref(key, value);
    }
  }
});
