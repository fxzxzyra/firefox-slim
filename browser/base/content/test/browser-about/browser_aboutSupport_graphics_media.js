/* Any copyright is dedicated to the Public Domain.
   http://creativecommons.org/publicdomain/zero/1.0/ */

"use strict";

add_task(async function test_graphics_media_sections_not_blank() {
  await BrowserTestUtils.withNewTab(
    { gBrowser, url: "about:support" },
    async function (browser) {
      let graphicsHasRows = await SpecialPowers.spawn(
        browser,
        [],
        async function () {
          let table = content.document.getElementById(
            "graphics-diagnostics-tbody"
          );
          await ContentTaskUtils.waitForCondition(
            () => table && !!table.children.length,
            "Graphics diagnostics table has rows"
          );
          return !!table.children.length;
        }
      );
      ok(graphicsHasRows, "Graphics section is not blank");

      let mediaHasRows = await SpecialPowers.spawn(
        browser,
        [],
        async function () {
          let table = content.document.getElementById("media-info-tbody");
          await ContentTaskUtils.waitForCondition(
            () => table && !!table.children.length,
            "Media info table has rows"
          );
          return !!table.children.length;
        }
      );
      ok(mediaHasRows, "Media section is not blank");
    }
  );
});

add_task(async function test_codec_support_matrix() {
  const { Troubleshoot } = ChromeUtils.importESModule(
    "resource://gre/modules/Troubleshoot.sys.mjs"
  );
  const original = Troubleshoot.snapshot;
  Troubleshoot.snapshot = async () => {
    const snapshot = await original.call(Troubleshoot);
    snapshot.media.codecSupportInfo =
      "AV1 SWDEC HWENC\nHEVC HWDEC HWENC\nVP8 SWENC\nOpus NONE";
    return snapshot;
  };

  try {
    await BrowserTestUtils.withNewTab(
      { gBrowser, url: "about:support" },
      async browser => {
        const support = await SpecialPowers.spawn(browser, [], async () => {
          const table = await ContentTaskUtils.waitForCondition(
            () => content.document.getElementById("codec-table"),
            "Codec support table is ready"
          );
          return Array.from(table.tBodies[0].rows, row =>
            Array.from(row.cells, (cell, i) =>
              i ? cell.className : cell.textContent
            )
          );
        });
        Assert.deepEqual(
          support,
          [
            ["AV1", "supported", "unsupported", "unsupported", "supported"],
            ["HEVC", "unsupported", "supported", "unsupported", "supported"],
            ["VP8", "unsupported", "unsupported", "supported", "unsupported"],
            ["Opus", "unsupported", "unsupported", "unsupported", "unsupported"],
          ],
          "Each codec reports software and hardware decoding and encoding independently"
        );
      }
    );
  } finally {
    Troubleshoot.snapshot = original;
  }
});
