/* Any copyright is dedicated to the Public Domain.
   https://creativecommons.org/publicdomain/zero/1.0/ */

"use strict";

let { MockRegistrar } = ChromeUtils.importESModule(
  "resource://testing-common/MockRegistrar.sys.mjs"
);

let { DownloadsTaskbar } = ChromeUtils.importESModule(
  "moz-src:///browser/components/downloads/DownloadsTaskbar.sys.mjs"
);

let gProgress = {};
function setProgressState(id, state, current, maximum) {
  gProgress[id].state = state;
  gProgress[id].current = current;
  gProgress[id].maximum = maximum;
}

let gMockGtkTaskbar = null;
add_setup(function registerMock() {
  gMockGtkTaskbar = MockRegistrar.register(
    "@mozilla.org/widget/taskbarprogress/gtk;1",
    {
      setProgressState(state, current, maximum) {
        setProgressState(this._currentWindowId, state, current, maximum);
      },
      setPrimaryWindow(aWindow) {
        this._currentWindowId = aWindow.docShell.outerWindowID;
        gProgress[this._currentWindowId] ??= {};
      },
      QueryInterface: ChromeUtils.generateQI([Ci.nsIGtkTaskbarProgress]),
    }
  );
});

registerCleanupFunction(async function () {
  await resetBetweenTests();
  MockRegistrar.unregister(gMockGtkTaskbar);
});

add_setup(function () {
  startServer();
});

function isProgressEqualTo(progress, kind, state, fraction) {
  is(progress.state, state, `${kind} taskbar progress state is ${state}`);

  if (fraction == 0 || state == Ci.nsITaskbarProgress.STATE_NO_PROGRESS) {
    // special-case since progress.maximum could also be zero
    is(progress.current, 0, `${kind} taskbar state is 0%`);
  } else {
    is(
      (progress.current / progress.maximum).toFixed(3),
      fraction.toFixed(3),
      `${kind} taskbar state is ${fraction * 100}%`
    );
  }
}

async function getDownloadsList({ isPrivate }) {
  return await Downloads.getList(
    isPrivate ? Downloads.PRIVATE : Downloads.PUBLIC
  );
}

async function addDownload({ isPrivate }) {
  let realBumpProgress = null;
  let untilDownloadStart = Promise.withResolvers();
  gProgressResponseCallback = bump => {
    realBumpProgress = bump;
    untilDownloadStart.resolve();
  };

  let download = await Downloads.createDownload({
    source: {
      url: httpUrl("progress"),
      isPrivate,
    },
    target: {
      path: gTestTargetFile.path,
    },
  });

  const downloadsList = await getDownloadsList({ isPrivate });
  await downloadsList.add(download);

  let downloadPromise = download.start();

  await untilDownloadStart.promise;
  let percent = 0;
  return {
    download,
    bumpProgress() {
      // Workaround for bug 1975797; see kProgressUpdateIntervalMs
      // in DownloadCore.sys.mjs. This timeout can be removed once that
      // is fixed.
      const { promise, resolve } = Promise.withResolvers();
      // eslint-disable-next-line mozilla/no-arbitrary-setTimeout
      setTimeout(resolve, 400);
      return promise
        .then(() => realBumpProgress())
        .then(() => {
          percent += 10;
          if (percent == 100) {
            return downloadPromise;
          }

          return promiseDownloadHasProgress(download, percent);
        });
    },
  };
}

async function removeDownload(download) {
  let list = await getDownloadsList({ isPrivate: download.source.isPrivate });
  return await list.remove(download);
}

async function resetBetweenTests() {
  DownloadsTaskbar.resetBetweenTests();

  // Reset progress bar state.
  gProgress = {};
}

async function testRepresentative({ isPrivateDownload, representative }) {
  await resetBetweenTests();

  await DownloadsTaskbar.registerIndicator(representative);

  let progress = gProgress[representative.docShell.outerWindowID];

  isProgressEqualTo(
    progress,
    "active",
    Ci.nsITaskbarProgress.STATE_NO_PROGRESS,
    0
  );

  let { download, downloadPromise, bumpProgress } = await addDownload({
    isPrivate: isPrivateDownload,
  });
  for (let i = 1; i <= 10; i++) {
    await bumpProgress();
    isProgressEqualTo(
      progress,
      "active",
      i === 10
        ? Ci.nsITaskbarProgress.STATE_NO_PROGRESS
        : Ci.nsITaskbarProgress.STATE_NORMAL,
      i === 10 ? 0 : i / 10
    );
  }

  await downloadPromise;
  await removeDownload(download);
}

async function testCombinedProgress(aWindow) {
  await resetBetweenTests();
  await DownloadsTaskbar.registerIndicator(aWindow);
  const progress = gProgress[aWindow.docShell.outerWindowID];

  // 'public' and 'private' are JS keywords
  let priv = await addDownload({ isPrivate: true });
  let pub = await addDownload({ isPrivate: false });
  isProgressEqualTo(
    progress,
    "perapp",
    Ci.nsITaskbarProgress.STATE_NO_PROGRESS,
    0
  );

  for (let i = 1; i <= 5; i++) {
    await priv.bumpProgress();
    isProgressEqualTo(
      progress,
      "perapp",
      Ci.nsITaskbarProgress.STATE_NORMAL,
      i / 10
    );
  }

  for (let i = 1; i <= 9; i++) {
    await pub.bumpProgress();
    isProgressEqualTo(
      progress,
      "perapp",
      Ci.nsITaskbarProgress.STATE_NORMAL,
      (i + 5) / 20
    );
  }

  for (let i = 6; i <= 9; i++) {
    await priv.bumpProgress();
    isProgressEqualTo(
      progress,
      "perapp",
      Ci.nsITaskbarProgress.STATE_NORMAL,
      // This download finishes as the other continues.
      (i + 9) / 20
    );
  }

  await pub.bumpProgress();
  await priv.bumpProgress();
  isProgressEqualTo(
    progress,
    "perapp",
    Ci.nsITaskbarProgress.STATE_NO_PROGRESS,
    0
  );

  await removeDownload(priv.download);
  await removeDownload(pub.download);
  await resetBetweenTests();
}

add_task(async function test_downloadsTaskbar() {
  // Test with one public and two private windows just to make sure the single
  // and multiple window cases work.
  let publicWindows = [window];
  let privateWindows = [
    await BrowserTestUtils.openNewBrowserWindow({
      private: true,
    }),
    await BrowserTestUtils.openNewBrowserWindow({
      private: true,
    }),
  ];

  for (const isPrivateDownload of [false, true]) {
    await testRepresentative({
      isPrivateDownload,
      representative: publicWindows[0],
    });
  }
  await testCombinedProgress(window);

  await BrowserTestUtils.closeWindow(privateWindows[0]);
  await BrowserTestUtils.closeWindow(privateWindows[1]);
});

add_task(async function test_progress_moves_when_window_closes() {
  const representative = await BrowserTestUtils.openNewBrowserWindow();
  await resetBetweenTests();
  await DownloadsTaskbar.registerIndicator(representative);
  const { download, downloadPromise, bumpProgress } = await addDownload({
    isPrivate: false,
  });
  await bumpProgress();
  await BrowserTestUtils.closeWindow(representative);

  await BrowserTestUtils.waitForCondition(
    () =>
      gProgress[window.docShell.outerWindowID]?.state ==
      Ci.nsITaskbarProgress.STATE_NORMAL
  );
  isProgressEqualTo(
    gProgress[window.docShell.outerWindowID],
    "replacement window",
    Ci.nsITaskbarProgress.STATE_NORMAL,
    0.1
  );
  for (let i = 2; i <= 10; ++i) {
    await bumpProgress();
  }
  await downloadPromise;
  await removeDownload(download);
});
