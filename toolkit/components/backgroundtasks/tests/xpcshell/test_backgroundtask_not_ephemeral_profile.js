/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

add_task(async function test_not_ephemeral_profile() {
  const save = value =>
    do_backgroundtask("not_ephemeral_profile", { extraArgs: [String(value)] });

  // A previous run may have left a value in the persistent profile.
  await save(80);
  Assert.equal(await save(81), 80);
  Assert.equal(await save(82), 81);
});
