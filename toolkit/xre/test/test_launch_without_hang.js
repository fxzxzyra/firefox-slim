// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at http://mozilla.org/MPL/2.0/.

"use strict";

const { AppConstants } = ChromeUtils.importESModule(
  "resource://gre/modules/AppConstants.sys.mjs"
);
const { Subprocess } = ChromeUtils.importESModule(
  "resource://gre/modules/Subprocess.sys.mjs"
);
const { clearTimeout, setTimeout } = ChromeUtils.importESModule(
  "resource://gre/modules/Timer.sys.mjs"
);

const APP_TIMER_TIMEOUT_MS = 1000 * 15;
const TRY_COUNT = 50;

function getFirefoxExecutableFile() {
  const file = Services.dirsvc.get("XREAppBin", Ci.nsIFile);
  file.append(AppConstants.MOZ_APP_NAME);
  return file;
}

async function discardOutput(pipe) {
  while ((await pipe.read()).byteLength) {
    // Drain the pipe so child output cannot block startup.
  }
}

async function launchBrowser(command, environment, attempt) {
  const process = await Subprocess.call({
    command,
    arguments: ["-test-launch-without-hang"],
    environment,
    environmentAppend: true,
    stderr: "stdout",
  });
  const exited = process.wait().then(async result => {
    await process.stdout.close(true).catch(error => {
      if (error.errorCode !== Subprocess.ERROR_END_OF_FILE) {
        throw error;
      }
    });
    return result;
  });
  const completed = Promise.all([exited, discardOutput(process.stdout)]).then(
    ([result]) => result
  );
  let timer;
  try {
    const timeout = new Promise(resolve => {
      // eslint-disable-next-line mozilla/no-arbitrary-setTimeout -- Startup watchdog, not a synchronization delay.
      timer = setTimeout(() => resolve(null), APP_TIMER_TIMEOUT_MS);
    });
    const result = await Promise.race([completed, timeout]);
    Assert.notEqual(
      result,
      null,
      `Startup attempt ${attempt} finished in time`
    );
    Assert.equal(
      result.exitCode,
      0,
      `Startup attempt ${attempt} exited cleanly`
    );
  } finally {
    clearTimeout(timer);
    await process.kill();
    await completed;
  }
}

add_task(async function test_launch_without_hang() {
  const environment = {
    MOZ_CRASHREPORTER_DISABLE: null,
    MOZ_CRASHREPORTER: "1",
    MOZ_CRASHREPORTER_NO_REPORT: "1",
    MOZ_CRASHREPORTER_SHUTDOWN: "1",
    XPCOM_DEBUG_BREAK: "stack-and-abort",
  };
  const command = getFirefoxExecutableFile().path;
  for (let attempt = 1; attempt <= TRY_COUNT; attempt++) {
    info(`Startup attempt ${attempt}`);
    await launchBrowser(command, environment, attempt);
  }
});
