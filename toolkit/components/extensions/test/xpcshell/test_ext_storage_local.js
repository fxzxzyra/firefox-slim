"use strict";

AddonTestUtils.init(this);

add_task(async function setup() {
  await ExtensionTestUtils.startAddonManager();
});

add_task(function test_storage_local_idb_backend() {
  return test_background_page_storage("local");
});

add_task(function test_storage_local_onChanged_event_page() {
  return test_storage_change_event_page("local");
});

add_task(async function test_storage_local_empty_events() {
  return test_storage_empty_events("local");
});

add_task(async function test_storage_local_idb_get_bytes_in_use() {
  return test_get_bytes_in_use("local");
});
