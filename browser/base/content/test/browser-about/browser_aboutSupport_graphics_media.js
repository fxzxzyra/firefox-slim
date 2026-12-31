/* Any copyright is dedicated to the Public Domain.
   http://creativecommons.org/publicdomain/zero/1.0/ */

"use strict";

add_task(async function test_graphics_media_sections_not_blank() {
  await BrowserTestUtils.withNewTab(
    { gBrowser, url: "about:support" },
    async function (browser) {
      await SpecialPowers.spawn(browser, [], async () => {
        for (const id of ["graphics-diagnostics-tbody", "media-info-tbody"]) {
          const table = content.document.getElementById(id);
          await ContentTaskUtils.waitForCondition(
            () => table.rows.length,
            "Waiting for " + id
          );
          Assert.greater(table.rows.length, 0, id + " has diagnostic rows");
        }
      });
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
            [
              "Opus",
              "unsupported",
              "unsupported",
              "unsupported",
              "unsupported",
            ],
          ],
          "Each codec reports software and hardware decoding and encoding independently"
        );
      }
    );
  } finally {
    Troubleshoot.snapshot = original;
  }
});
