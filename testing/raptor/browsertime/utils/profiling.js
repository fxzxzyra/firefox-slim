/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

/* eslint-disable no-unsanitized/method */

const fs = require("fs");
const path = require("path");

async function getBrowsertimeResultsPath(context, commands, createDirectories) {
  // Import needs to be done here because importing at the top-level
  // requires a wrapped async function call, but that import can then
  // only be used within the wrapped async call. Outside of it, the imported
  // variable is undefined.
  const pathToFolder = await import(
    path.join(
      process.env.BROWSERTIME_ROOT,
      "node_modules",
      "browsertime",
      "lib",
      "support",
      "pathToFolder.js"
    )
  );

  const browsertimeResultsPath = path.join(
    context.options.resultDir,
    await pathToFolder.pathToFolder(
      commands.measure.result[0].browserScripts.pageinfo.url,
      context.options
    )
  );

  if (createDirectories) {
    try {
      await fs.promises.mkdir(browsertimeResultsPath, { recursive: true });
    } catch (err) {
      context.log.info(
        `Failed to create browsertime results path directories: ${err}`
      );
    }
  }

  return browsertimeResultsPath;
}

async function moveToBrowsertimeResultsPath(
  destFilename,
  srcFilepath,
  context,
  commands
) {
  const browsertimeResultsPath = await getBrowsertimeResultsPath(
    context,
    commands,
    true
  );
  const destFilepath = path.join(browsertimeResultsPath, destFilename);

  try {
    await fs.promises.rename(srcFilepath, destFilepath);
  } catch (err) {
    context.log.info(
      `Failed to rename/copy file into browsertime results: ${err}`
    );
  }

  return destFilepath;
}

function logCommands(commands, logger, command, printFirstArg) {
  let object = commands;
  let path = command.split(".");
  while (path.length > 1) {
    object = object[path.shift()];
  }
  let methodName = path[0];
  let originalFun = object[methodName];
  object[methodName] = async function () {
    let logString = ": " + command;
    if (printFirstArg && arguments.length) {
      logString += ": " + arguments[0];
    }
    logger.info("BEGIN" + logString);
    let rv = await originalFun.apply(object, arguments);
    logger.info("END" + logString);
    return rv;
  };
}

async function logTask(context, logString, task) {
  context.log.info("BEGIN: " + logString);
  let rv = await task();
  context.log.info("END: " + logString);

  return rv;
}

function logTest(name, test) {
  return async function wrappedTest(context, commands) {
    for (let [commandName, printFirstArg] of [
      ["addText.bySelector", true],
      ["click.byXpath", true],
      ["click.byXpathAndWait", true],
      ["js.run", false],
      ["js.runAndWait", false],
      ["js.runPrivileged", false],
      ["measure.add", true],
      ["measure.addObject", false],
      ["measure.start", true],
      ["measure.stop", false],
      ["mouse.doubleClick.bySelector", true],
      ["mouse.doubleClick.byXpath", true],
      ["mouse.singleClick.bySelector", true],
      ["navigate", true],
      ["profiler.start", false],
      ["profiler.stop", false],
      ["trace.start", false],
      ["trace.stop", false],
      ["wait.byTime", true],
    ]) {
      logCommands(commands, context.log, commandName, printFirstArg);
    }

    let iterationName = "iteration";
    if (
      context.options.firefox.geckoProfiler ||
      context.options.browsertime.expose_profiler === "true"
    ) {
      iterationName = "profiling iteration";
    }
    let logString = `: ${iterationName} ${context.index}: ${name}`;
    context.log.info("BEGIN" + logString);
    let rv = await test(context, commands);
    context.log.info("END" + logString);

    return rv;
  };
}

/**
 * Front-load or postpone Firefox background work that would otherwise run
 * during the first measured iterations. Each step is independent, and a
 * failing step is logged rather than failing the test.
 */
async function deferBackgroundTasks(context, commands) {
  const failures = await commands.js.runPrivilegedAsync(`
    const done = arguments[arguments.length - 1];
    const steps = {
      // Load GMP code now instead of during its late idle callback.
      "GMP": () => {
        ChromeUtils.importESModule(
          "resource://gre/modules/GMPInstallManager.sys.mjs"
        );
      },
      // Write the pending session now. The interval prefs from the Raptor
      // profile then defer the next save.
      "session store": async () => {
        const { SessionSaver } = ChromeUtils.importESModule(
          "moz-src:///browser/components/sessionstore/SessionSaver.sys.mjs"
        );
        await SessionSaver.run();
      },
      // Collect and compact the parent's startup garbage now. Without a
      // settle delay, the startup GCs would otherwise run during the
      // measurement.
      "garbage collection": () => {
        Cu.forceGC();
        Cu.forceCC();
        Cu.forceShrinkingGC();
      },
    };
    (async () => {
      const failures = [];
      for (const [name, step] of Object.entries(steps)) {
        try {
          await step();
        } catch (e) {
          failures.push(name + ": " + e);
        }
      }
      return failures;
    })().then(done, e => done([String(e)]));
  `);
  for (const failure of failures) {
    context.log.warn(`Failed to defer background task ${failure}`);
  }
}

module.exports = {
  deferBackgroundTasks,
  logTest,
  logTask,
  getBrowsertimeResultsPath,
  moveToBrowsertimeResultsPath,
};
