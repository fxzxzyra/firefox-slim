/* Any copyright is dedicated to the Public Domain.
   http://creativecommons.org/publicdomain/zero/1.0/ */

"use strict";

add_task(async function test_no_checkpoints() {
  do_get_profile();

  await promiseStartupWith({
    session: { version: ["sessionrestore", 1], windows: [], savedGroups: [] },
  });

  Assert.ok(SessionStartup.previousSessionCrashed);
  Assert.deepEqual(
    shutdownSuccessEvents(),
    [
      {
        shutdown_ok: "true",
        shutdown_reason: "checkpoints-unavailable",
      },
    ],
    "An unclean shutdown is recorded once, with shutdown_ok inverted."
  );
  Assert.deepEqual(
    shutdownOkCounts(),
    { clean: null, unclean: 1 },
    "shutdown_ok counts the shutdown as unclean."
  );
});
