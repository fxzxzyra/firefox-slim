"use strict";

const DUMMY_URL =
  getRootDirectory(gTestPath).replace(
    "chrome://mochitests/content",
    "http://example.com"
  ) + "/dummy.html";

const SAMPLE_SIZE = 10;
const NS_PER_MS = 1000000;

// Process and thread CPU times may have different precision just after a fork.
const LINUX_ROUNDING_ERROR = 20.0 * NS_PER_MS;

function checkProcessCpuTime(proc) {
  if (proc.cpuTime > 0) {
    Assert.greater(proc.threads.length, 0, "Got some threads");
  } else {
    // With ForkServer on Linux it can happen a process has just been forked
    // and has not been doing anything yet
    Assert.equal(proc.threads.length, 1, "Got one thread");
    Assert.equal(proc.threads[0].name, "forkserver", "Got one forkserver");
  }

  if (!proc.threads.some(thread => thread.cpuTime > 0)) {
    // Reading /proc can round short thread CPU times down to zero.
    Assert.less(
      proc.cpuTime / proc.threads.length,
      LINUX_ROUNDING_ERROR,
      `No CPU time (${proc.cpuTime}) in the threads (${proc.threads.length}) on Linux, but within rounding errors`
    );
  }

  let cpuThreads = 0;
  for (let thread of proc.threads) {
    cpuThreads += Math.floor(thread.cpuTime / NS_PER_MS);
  }
  // Add 1ms to the process CPU time because ProcInfo captures the CPU time for
  // the whole process first and then for each of the threads, so the process
  // CPU time might have increased slightly in the meantime.
  let processCpuTime = Math.floor(proc.cpuTime / NS_PER_MS) + 1;
  Assert.greaterOrEqual(
    processCpuTime,
    cpuThreads,
    "The total CPU time of the process should be at least the sum of the CPU time spent by the still alive threads"
  );
}

add_task(async function test_proc_info() {
  const url = "about:privatebrowsing";
  const tabs = [];
  registerCleanupFunction(() => {
    for (const tab of tabs) {
      BrowserTestUtils.removeTab(tab);
    }
  });
  for (let i = 0; i < 5; ++i) {
    tabs.push(await BrowserTestUtils.openNewForegroundTab(gBrowser, url));
  }

  await BrowserTestUtils.withNewTab(
    { gBrowser, url: DUMMY_URL },
    async function () {
      // We test `SAMPLE_SIZE` times to increase a tad the chance of encountering race conditions.
      for (let z = 0; z < SAMPLE_SIZE; z++) {
        let parentProc = await ChromeUtils.requestProcInfo();

        Assert.equal(
          parentProc.type,
          "browser",
          "Parent proc type should be browser"
        );

        checkProcessCpuTime(parentProc);

        Assert.ok(
          parentProc.threads.some(thread => thread.name),
          "At least one of the threads of the parent process is named"
        );

        Assert.greater(parentProc.memory, 0, "Memory was set");

        // While it's very unlikely that the parent will disappear while we're running
        // tests, some children can easily vanish. So we go twice through the list of
        // children. Once to test stuff that all process data respects the invariants
        // that don't care whether we have a race condition and once to test that at
        // least one well-known process that should not be able to vanish during
        // the test respects all the invariants.
        for (let childProc of parentProc.children) {
          Assert.notEqual(
            childProc.type,
            "browser",
            "Child proc type should not be browser"
          );

          Assert.notEqual(
            childProc.childID,
            0,
            "Child proc childID should have been set"
          );
          Assert.notEqual(
            childProc.type,
            "unknown",
            "Child proc type should be known"
          );
          if (childProc.type == "webIsolated") {
            Assert.notEqual(
              childProc.origin || "",
              "",
              "Child process should have an origin"
            );
          }

          checkProcessCpuTime(childProc);
        }

        const windows = new Map();
        for (const child of parentProc.children) {
          if (child.type != "privilegedabout") {
            continue;
          }
          for (const win of child.windows) {
            windows.set(win.outerWindowId, { win, child });
          }
        }

        for (const tab of tabs) {
          const id = tab.linkedBrowser.outerWindowID;
          Assert.greater(id, 0, "The loaded browser has an outer window");
          const entry = windows.get(id);
          Assert.ok(entry, "The privileged process reports the opened window");
          Assert.greater(entry.child.memory, 0, "Memory was set");
          Assert.equal(entry.win.documentURI.spec, url);
        }
      }
    }
  );
});
