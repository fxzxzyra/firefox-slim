/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

/**
 * Crash Monitor
 *
 * Monitors execution of a program to detect possible crashes. After
 * program termination, the monitor can be queried during the next run
 * to determine whether the last run exited cleanly or not.
 *
 * The monitoring is done by registering and listening for special
 * notifications, or checkpoints, known to be sent by the monitored
 * program as different stages in the execution are reached. As they
 * are observed, these notifications are written asynchronously to a
 * checkpoint file.
 *
 * During next program startup the crash monitor reads the checkpoint
 * file from the last session. If notifications are missing, a crash
 * has likely happened. By inspecting the notifications present, it is
 * possible to determine what stages were reached in the program
 * before the crash.
 *
 * Note that since the file is written asynchronously it is possible
 * that a received notification is lost if the program crashes right
 * after a checkpoint, but before crash monitor has been able to write
 * it to disk. Thus, while the presence of a notification in the
 * checkpoint file tells us that the corresponding stage was reached
 * during the last run, the absence of a notification after a crash
 * does not necessarily tell us that the checkpoint wasn't reached.
 */

import { PrivateBrowsingUtils } from "resource://gre/modules/PrivateBrowsingUtils.sys.mjs";

const SESSIONSTORE_WINDOWS_RESTORED_TOPIC = "sessionstore-windows-restored";
const SESSIONSTORE_FINAL_STATE_WRITE_COMPLETE_TOPIC =
  "sessionstore-final-state-write-complete";

const NOTIFICATIONS = [
  "final-ui-startup",
  SESSIONSTORE_WINDOWS_RESTORED_TOPIC,
  "quit-application-granted",
  "quit-application",
  "profile-change-net-teardown",
  "profile-change-teardown",
  SESSIONSTORE_FINAL_STATE_WRITE_COMPLETE_TOPIC,
];

const path = PathUtils.join(PathUtils.profileDir, "sessionCheckpoints.json");
const checkpoints = {};
const finalWrite = Promise.withResolvers();
let previousCheckpoints;

async function loadPreviousCheckpoints() {
  try {
    const data = await IOUtils.readJSON(path);
    if (data && typeof data == "object" && !Array.isArray(data)) {
      return Object.freeze(data);
    }
    console.error("Invalid crash monitor data");
  } catch (ex) {
    if (ex.name != "NotFoundError") {
      console.error("Error while loading crash monitor data:", ex.message);
    }
  }
  return null;
}

async function writeCheckpoint(topic) {
  checkpoints[topic] = true;
  return IOUtils.writeJSON(path, checkpoints, { tmpPath: path + ".tmp" });
}

export const CrashMonitor = Object.freeze({
  get previousCheckpoints() {
    if (!previousCheckpoints) {
      throw new Error(
        "CrashMonitor must be initialized before getting previous checkpoints"
      );
    }
    return previousCheckpoints;
  },

  init() {
    if (previousCheckpoints) {
      throw new Error("CrashMonitor.init() must only be called once!");
    }

    previousCheckpoints = loadPreviousCheckpoints();
    checkpoints["profile-after-change"] = true;
    for (const topic of NOTIFICATIONS) {
      Services.obs.addObserver(this, topic);
    }

    IOUtils.profileBeforeChange.addBlocker(
      "CrashMonitor: Finish writing session checkpoints",
      async () => {
        await writeCheckpoint("profile-before-change");
        // Private sessions and sessions that never restored windows may
        // shut down without a final SessionStore notification.
        if (
          !PrivateBrowsingUtils.permanentPrivateBrowsing &&
          checkpoints[SESSIONSTORE_WINDOWS_RESTORED_TOPIC]
        ) {
          await finalWrite.promise;
        }
      },
      () => checkpoints
    );
    return previousCheckpoints;
  },

  observe(subject, topic) {
    // Only the first occurrence of each checkpoint matters.
    Services.obs.removeObserver(this, topic);
    const write = writeCheckpoint(topic).catch(console.error);
    if (topic == SESSIONSTORE_FINAL_STATE_WRITE_COMPLETE_TOPIC) {
      finalWrite.resolve(write);
    }
  },
});
