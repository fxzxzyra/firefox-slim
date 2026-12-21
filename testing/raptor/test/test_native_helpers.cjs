/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

const assert = require("node:assert/strict");
const fs = require("node:fs");
const { createRequire } = require("node:module");
const path = require("node:path");
const vm = require("node:vm");

const scripts = path.resolve(__dirname, "../browsertime");
const log = { info() {} };

async function measurements() {
  for (const [cpu, time] of [
    [true, true],
    [true, false],
    [false, true],
    [false, false],
  ]) {
    const file = path.join(scripts, "utils/support_measurements.js");
    const snapshots = [
      [{ times: { user: 100, sys: 50 } }, { times: { user: 200, sys: 20 } }],
      [{ times: { user: 110, sys: 60 } }, { times: { user: 205, sys: 25 } }],
    ];
    const clock = [10, 50.5625];
    const records = [];
    const module = { exports: {} };
    const nativeRequire = createRequire(file);
    vm.runInNewContext(
      fs.readFileSync(file, "utf8"),
      {
        module,
        require: name =>
          name === "os"
            ? {
                type: () => "Linux",
                release: () => "6.0",
                cpus: () => snapshots.shift(),
              }
            : nativeRequire(name),
        performance: { now: () => clock.shift() },
      },
      { filename: file }
    );
    const api = module.exports;
    await assert.rejects(() => api.startMeasurements());
    await assert.rejects(() => api.stopMeasurements());
    await assert.rejects(() => api.finalizeMeasurements());
    const context = { log, options: { browser: "firefox" } };
    const commands = {
      measure: {
        addObject: value => records.push(JSON.parse(JSON.stringify(value))),
      },
    };
    await api.initializeMeasurements(context, commands, cpu, false, time);
    await api.startMeasurements(context, commands);
    await api.stopMeasurements();
    await api.finalizeMeasurements();
    const expected = [];
    if (cpu) expected.push({ cpuTime: [30] });
    if (time) expected.push({ "wallclock-for-tracking-only": [40.56] });
    assert.deepEqual(records, expected);
  }
}

async function scenario() {
  const events = [];
  const noop = async () => {};
  const commands = {
    addText: { bySelector: noop },
    click: { byXpath: noop, byXpathAndWait: noop },
    js: { run: noop, runAndWait: noop, runPrivileged: noop },
    measure: {
      add: noop,
      addObject: noop,
      start: async () => events.push(["start"]),
      stop: async () => events.push(["stop"]),
    },
    mouse: {
      doubleClick: { bySelector: noop, byXpath: noop },
      singleClick: { bySelector: noop },
    },
    navigate: async url => events.push(["navigate", url]),
    profiler: { start: noop, stop: noop },
    trace: { start: noop, stop: noop },
    wait: { byTime: async delay => events.push(["wait", delay]) },
  };
  const context = {
    log,
    index: 0,
    options: {
      firefox: {},
      browsertime: {
        page_cycles: 2,
        page_cycle_delay: 5,
        post_startup_delay: 3,
        scenario_time: 7,
      },
    },
  };
  const run = require(path.join(scripts, "browsertime_scenario.js"));
  assert.equal(await run(context, commands), true);
  const cycle = [
    ["navigate", "about:blank"],
    ["wait", 5],
    ["start"],
    ["wait", 7],
    ["stop"],
  ];
  assert.deepEqual(events, [["wait", 3], ...cycle, ...cycle]);
}

const cases = { measurements, scenario };
assert(Object.hasOwn(cases, process.argv[2]));
cases[process.argv[2]]().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
