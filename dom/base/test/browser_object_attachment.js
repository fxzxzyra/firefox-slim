ChromeUtils.defineESModuleGetters(this, {
  Downloads: "resource://gre/modules/Downloads.sys.mjs",
});

const httpsTestRoot = getRootDirectory(gTestPath).replace(
  "chrome://mochitests/content",
  "https://example.com"
);

add_setup(async function () {
  await SpecialPowers.pushPrefEnv({
    set: [["browser.download.useDownloadDir", true]],
  });
  const mimeService = Cc["@mozilla.org/mime;1"].getService(Ci.nsIMIMEService);
  const handlerService = Cc[
    "@mozilla.org/uriloader/handler-service;1"
  ].getService(Ci.nsIHandlerService);
  // The attachment's server MIME type and its PDF extension must both use the
  // download path, independently of applications installed on the test host.
  for (const type of ["application/pdf", "application/octet-stream"]) {
    const handler = mimeService.getFromTypeAndExtension(type, "");
    const existed = handlerService.exists(handler);
    const action = handler.preferredAction;
    const ask = handler.alwaysAskBeforeHandling;
    registerCleanupFunction(() => {
      const restored = mimeService.getFromTypeAndExtension(type, "");
      restored.preferredAction = action;
      restored.alwaysAskBeforeHandling = ask;
      if (existed) {
        handlerService.store(restored);
      } else {
        handlerService.remove(restored);
      }
    });
    handler.preferredAction = Ci.nsIHandlerInfo.saveToDisk;
    handler.alwaysAskBeforeHandling = false;
    handlerService.store(handler);
  }
});

async function loadAndCheck(file, displayInline, downloadFile = null) {
  // Get the downloads list and add a view to listen for a download to be added.
  // We do this even if we aren't going to download anything, so we notice if a
  // download is started.
  let download;
  let resolveDownload;
  const downloadAdded = new Promise(resolve => {
    resolveDownload = resolve;
  });
  let downloadList = await Downloads.getList(Downloads.ALL);
  let downloadView = {
    onDownloadAdded(aDownload) {
      info("download added");
      ok(downloadFile, "Should be expecting a download");
      download = aDownload;

      resolveDownload();
    },
  };
  await downloadList.addView(downloadView);

  try {
    // Open the new URL and perform the load.
    await BrowserTestUtils.withNewTab(
      `${httpsTestRoot}/${file}`,
      async browser => {
        is(
          browser.browsingContext.children.length,
          displayInline ? 1 : 0,
          `Should ${displayInline ? "not " : ""}have a child frame`
        );

        await SpecialPowers.spawn(
          browser,
          [displayInline],
          async displayInline => {
            let obj = content.document.querySelector("object");
            is(
              obj.displayedType,
              displayInline
                ? Ci.nsIObjectLoadingContent.TYPE_DOCUMENT
                : Ci.nsIObjectLoadingContent.TYPE_FALLBACK,
              `should be displaying TYPE_${displayInline ? "DOCUMENT" : "FALLBACK"}`
            );
          }
        );
      }
    );

    if (downloadFile) {
      await downloadAdded;
    }
    if (downloadFile) {
      is(
        download.source.url,
        `${httpsTestRoot}/${downloadFile}`,
        "Download has the correct source"
      );
    } else {
      is(download, undefined, "Should not have seen a download");
    }
  } finally {
    downloadList.removeView(downloadView);
    if (download) {
      await downloadList.remove(download);
      await download.finalize(true);
    }
  }
}

add_task(async function test_pdf_object_attachment() {
  await SpecialPowers.pushPrefEnv({
    set: [["dom.navigation.object_embed.allow_retargeting", false]],
  });

  // An unsupported attachment falls back without starting a download.
  await loadAndCheck("file_pdf_object_attachment.html", false);
});

add_task(async function test_img_object_attachment() {
  await SpecialPowers.pushPrefEnv({
    set: [["dom.navigation.object_embed.allow_retargeting", false]],
  });

  // Image attachment should display inline.
  await loadAndCheck("file_img_object_attachment.html", true);
});

add_task(async function test_svg_object_attachment() {
  await SpecialPowers.pushPrefEnv({
    set: [["dom.navigation.object_embed.allow_retargeting", false]],
  });

  // SVG attachment should fail to load.
  await loadAndCheck("file_svg_object_attachment.html", false);
});

add_task(async function test_html_object_attachment() {
  await SpecialPowers.pushPrefEnv({
    set: [["dom.navigation.object_embed.allow_retargeting", false]],
  });

  // HTML attachment should fail to load.
  await loadAndCheck("file_html_object_attachment.html", false);
});

add_task(async function test_pdf_object_attachment_allow_retargeting() {
  await SpecialPowers.pushPrefEnv({
    set: [["dom.navigation.object_embed.allow_retargeting", true]],
  });

  // Retargeting an unsupported attachment downloads it instead of embedding it.
  await loadAndCheck(
    "file_pdf_object_attachment.html",
    false,
    "file_pdf_attachment.pdf"
  );
});

add_task(async function test_img_object_attachment_allow_retargeting() {
  await SpecialPowers.pushPrefEnv({
    set: [["dom.navigation.object_embed.allow_retargeting", true]],
  });

  // Even if `allow_retargeting` is enabled, we always display images inline.
  await loadAndCheck("file_img_object_attachment.html", true);
});

add_task(async function test_svg_object_attachment_allow_retargeting() {
  await SpecialPowers.pushPrefEnv({
    set: [["dom.navigation.object_embed.allow_retargeting", true]],
  });

  // SVG attachments are downloaded if allow_retargeting is set.
  await loadAndCheck(
    "file_svg_object_attachment.html",
    false,
    "file_svg_attachment.svg"
  );
});

add_task(async function test_html_object_attachment_allow_retargeting() {
  await SpecialPowers.pushPrefEnv({
    set: [["dom.navigation.object_embed.allow_retargeting", true]],
  });

  // HTML attachments are downloaded if allow_retargeting is set.
  await loadAndCheck(
    "file_html_object_attachment.html",
    false,
    "file_html_attachment.html"
  );
});
