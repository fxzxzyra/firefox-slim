"use strict";

const { TestUtils } = ChromeUtils.importESModule(
  "resource://testing-common/TestUtils.sys.mjs"
);
const { clearTimeout, setTimeout } = ChromeUtils.importESModule(
  "resource://gre/modules/Timer.sys.mjs"
);

let PYTHON;

add_setup(async () => {
  PYTHON = await Subprocess.pathSearch(Services.env.get("PYTHON"));
});

// Both requests must reach the child, even after the parent exits.
async function fetchResponseText(url, method) {
  const controller = new AbortController();
  // DELETE also waits for IPC and process termination.
  const timeout = method === "DELETE" ? 10000 : 1000;
  // eslint-disable-next-line mozilla/no-arbitrary-setTimeout
  const timer = setTimeout(() => controller.abort(), timeout);
  try {
    const response = await fetch(url, { method, signal: controller.signal });
    return await response.text();
  } finally {
    clearTimeout(timer);
  }
}

async function do_test_spawn_parent_with_child() {
  const testCmd = "spawn_child_and_exit";
  const TEST_SCRIPT = do_get_file("data_test_child.py").path;
  info(`Launching proc: ${PYTHON} -u ${TEST_SCRIPT} ${testCmd}`);
  const proc = await Subprocess.call({
    command: PYTHON,
    arguments: ["-u", TEST_SCRIPT, testCmd],
  });
  const exitPromise = proc.wait();
  let exited = false;
  exitPromise.then(() => {
    exited = true;
  });

  info(`Spawned process with pid ${proc.pid}, waiting for child`);

  // We'll accumulate stdout, and reset what we've received so far after
  // checking that the content matches with our expectations.
  let stdoutText = "";
  let stdoutDonePromise = (async () => {
    let seenParentExit = false;
    for (let s; (s = await proc.stdout.readString()); ) {
      stdoutText += s;
      dump(`Received stdout from test script: ${s}\n`);

      seenParentExit ||= stdoutText.includes("parent_exit");
      if (!seenParentExit) {
        Assert.ok(!exited, "Process should not have exited yet");
      }
    }
  })();

  const EXPECTED_STDOUT_UNTIL_LISTENING = `\
1. parent_start
2. first_child_start_and_exit
3. parent_after_first_child_exit
4. spawned_child_start
5. Listening at `; // followed by http://127.0.0.1:<digits>\n
  const EXPECTED_STDOUT_AT_PARENT_EXIT = `\
6. child_received_http_request
7. data_from_child:kill_parent
8. parent_exit
`;
  const EXPECTED_STDOUT_AT_CHILD_EXIT = `\
9. spawned_child_exit
`;

  await TestUtils.waitForCondition(
    () => stdoutText.startsWith(EXPECTED_STDOUT_UNTIL_LISTENING),
    "Waiting for (parent) process to start child with listening HTTP server"
  );

  const url = stdoutText.replace(EXPECTED_STDOUT_UNTIL_LISTENING, "").trim();
  ok(/^http:\/\/127\.0\.0\.1:\d+$/.test(url), `Found server URL: ${url}`);
  stdoutText = ""; // Reset now that we have confirmed its content.

  // When the server receives this request, it triggers exit of the process.
  const [{ exitCode }, firstResponse] = await Promise.all([
    exitPromise,
    fetchResponseText(url, "DELETE"),
  ]);
  equal(exitCode, 0, "Got expected exit code");
  equal(stdoutText, EXPECTED_STDOUT_AT_PARENT_EXIT, "stdout before exit");
  stdoutText = "";
  equal(firstResponse, "child_process_still_alive_1", "Child handled DELETE");

  const secondResponse = await fetchResponseText(url, "GET");
  equal(secondResponse, "child_process_still_alive_2", "Child outlives parent");

  await stdoutDonePromise;
  equal(stdoutText, EXPECTED_STDOUT_AT_CHILD_EXIT, "Stdout from child");
}

// Tests spawning a process that exits after spawning a child process, and
// verify that the parent process is detected as exited, while the child
// process is still running.
add_task(async function test_spawn_child_outliving_parent_process() {
  await do_test_spawn_parent_with_child();
});

add_task(async function test_cleanup() {
  let { getSubprocessImplForTest } = ChromeUtils.importESModule(
    "resource://gre/modules/Subprocess.sys.mjs"
  );

  let worker = getSubprocessImplForTest().Process.getWorker();

  let openFiles = await worker.call("getOpenFiles", []);
  let processes = await worker.call("getProcesses", []);

  equal(openFiles.size, 0, "No remaining open files");
  equal(processes.size, 0, "No remaining processes");
});
