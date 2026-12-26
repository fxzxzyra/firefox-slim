/* Any copyright is dedicated to the Public Domain.
   http://creativecommons.org/publicdomain/zero/1.0/ */

"use strict";

async function loadSessionFixture() {
  return IOUtils.readJSON(
    PathUtils.join(do_get_cwd().path, "data", "sessionstore_complete.json")
  );
}

add_task(async function test_schema_smoke_test() {
  const sessionData = await loadSessionFixture();
  Assert.ok(sessionData.version[0], "Loaded session version metadata");

  const result = await SessionStore.validateState(sessionData);
  Assert.ok(result, "Got a validation result object");
  if (!result.valid) {
    info(`Failed validation: ${JSON.stringify(result.errors)}`);
  }
  Assert.ok(result.valid, "The session file matches the schema");
});

add_task(async function test_schema_rejects_invalid_session_state() {
  const sessionData = await loadSessionFixture();
  const cases = [
    {
      name: "missing version",
      mutate(state) {
        delete state.version;
      },
    },
    {
      name: "invalid tab collection",
      mutate(state) {
        state.windows[0].tabs = {};
      },
    },
    {
      name: "invalid history URL type",
      mutate(state) {
        state.windows[0].tabs[0].entries[0].url = 42;
      },
    },
  ];

  for (const { name, mutate } of cases) {
    const state = structuredClone(sessionData);
    mutate(state);
    const result = await SessionStore.validateState(state);
    Assert.ok(result, `${name}: got a validation result`);
    Assert.ok(!result.valid, `${name}: invalid state is rejected`);
  }
});
