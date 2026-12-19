/* Any copyright is dedicated to the Public Domain.
   http://creativecommons.org/publicdomain/zero/1.0/ */

"use strict";

add_setup(function test_setup() {
  // FOG needs a profile directory to put its data in.
  do_get_profile();

  // We need to initialize it once, otherwise operations will be stuck in the pre-init queue.
  Services.fog.initializeFOG();
});

add_task(function test_distribution_works() {
  let dist = Services.fog.testGetDistribution();
  const empty = { name: null };
  Assert.deepEqual(dist, empty, "Initial distribution should be empty.");

  Services.fog.updateDistribution("name");

  dist = Services.fog.testGetDistribution();
  Assert.deepEqual(dist, { name: "name" }, "Must give what it got.");

  Services.fog.clearDistribution();
  dist = Services.fog.testGetDistribution();
  Assert.deepEqual(dist, empty, "Distribution should be empty.");
});
