/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

const { logTest, logTask } = require("./utils/profiling");

module.exports = logTest(
  "browsertime scenario test",
  async function (context, commands) {
    context.log.info("Starting a browsertime scenario test");
    let page_cycles = context.options.browsertime.page_cycles;
    let page_cycle_delay = context.options.browsertime.page_cycle_delay;
    let post_startup_delay = context.options.browsertime.post_startup_delay;
    let scenario_time = context.options.browsertime.scenario_time;

    context.log.info(
      "Waiting for %d ms (post_startup_delay)",
      post_startup_delay
    );
    await commands.wait.byTime(post_startup_delay);

    for (let count = 0; count < page_cycles; count++) {
      await logTask(context, "cycle " + count, async function () {
        context.log.info("Navigating to about:blank");
        await commands.navigate("about:blank");

        context.log.info(
          "Cycle %d, waiting for %d ms",
          count,
          page_cycle_delay
        );
        await commands.wait.byTime(page_cycle_delay);

        context.log.info("Cycle %d, starting the measure", count);

        // Run the test
        await commands.measure.start("about:blank test");
        context.log.info("Waiting for %d ms for this scenario", scenario_time);
        await commands.wait.byTime(scenario_time);
        await commands.measure.stop();
      });
    }
    context.log.info("Browsertime scenario test ended.");
    return true;
  }
);
