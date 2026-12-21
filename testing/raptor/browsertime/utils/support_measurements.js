/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

/* eslint-disable mozilla/avoid-Date-timing */

const os = require("os");

const {
  gatherWindowsPowerUsage,
  startWindowsPowerProfiling,
  stopWindowsPowerProfiling,
} = require("./profiling");

class SupportMeasurements {
  constructor(context, commands, measureCPU, measurePower, measureTime) {
    this.context = context;
    this.commands = commands;
    this.testTimes = [];

    this.isWindows11 =
      os.type() == "Windows_NT" && /10.0.2[2-9]/.test(os.release());

    this.measurementMap = {
      cpuTime: {
        run: measureCPU,
        initialize: null,
        start: "_startMeasureCPU",
        stop: "_stopMeasureCPU",
        finalize: null,
      },
      powerUsageSupport: {
        run: measurePower,
        initialize: "_initializeMeasurePower",
        start: "_startMeasurePower",
        stop: "_stopMeasurePower",
        finalize: "_finalizeMeasurePower",
      },
      "wallclock-for-tracking-only": {
        run: measureTime,
        initialize: null,
        start: "_startMeasureTime",
        stop: "_stopMeasureTime",
        finalize: null,
      },
    };
  }

  async _startMeasureCPU() {
    this.context.log.info("Starting CPU Time measurements");

    this.startCPUTimes = os.cpus().map(c => c.times);
  }

  async _stopMeasureCPU(measurementName) {
    let endCPUTimes = os.cpus().map(c => c.times);
    const totalTime = endCPUTimes
      .map(
        (times, i) =>
          times.user -
          this.startCPUTimes[i].user +
          (times.sys - this.startCPUTimes[i].sys)
      )
      .reduce((currSum, val) => currSum + val, 0);

    this.context.log.info(`Total CPU time: ${totalTime}ms`);
    this.commands.measure.addObject({
      [measurementName]: [totalTime],
    });
  }

  async _initializeMeasurePower() {
    this.context.log.info("Initializing power usage measurements");
    if (this.isWindows11) {
      await startWindowsPowerProfiling(this.context.index);
    }
  }

  async _startMeasurePower() {
    this.context.log.info("Starting power usage measurements");
    this.startPowerTime = Date.now();
  }

  async _stopMeasurePower() {
    this.context.log.info("Taking power usage measurements");
    if (this.isWindows11) {
      this.testTimes.push([this.startPowerTime, Date.now()]);
    }
  }

  async _finalizeMeasurePower() {
    this.context.log.info("Finalizing power usage measurements");
    if (this.isWindows11) {
      await stopWindowsPowerProfiling();

      let powerData = await gatherWindowsPowerUsage(this.testTimes);
      powerData.forEach((powerUsage, ind) => {
        if (!this.commands.measure.result[ind].extras.powerUsageSupport) {
          this.commands.measure.result[ind].extras.powerUsageSupport = [];
        }
        this.commands.measure.result[ind].extras.powerUsageSupport.push({
          powerUsageSupport: powerUsage,
        });
      });
    }
  }

  async _startMeasureTime() {
    this.context.log.info("Starting wallclock measurement");
    this.startTime = performance.now();
  }

  async _stopMeasureTime(measurementName) {
    this.context.log.info("Taking wallclock measurement");
    this.commands.measure.addObject({
      [measurementName]: [
        parseFloat((performance.now() - this.startTime).toFixed(2)),
      ],
    });
  }

  async reset(context, commands) {
    this.testTimes = [];
    this.context = context;
    this.commands = commands;
  }

  async initialize() {
    for (let measurementName in this.measurementMap) {
      let measurementInfo = this.measurementMap[measurementName];
      if (!(measurementInfo.run && measurementInfo.initialize)) {
        continue;
      }
      await this[measurementInfo.initialize](measurementName);
    }
  }

  async start() {
    for (let measurementName in this.measurementMap) {
      let measurementInfo = this.measurementMap[measurementName];
      if (!(measurementInfo.run && measurementInfo.start)) {
        continue;
      }
      await this[measurementInfo.start](measurementName);
    }
  }

  async stop() {
    for (let measurementName in this.measurementMap) {
      let measurementInfo = this.measurementMap[measurementName];
      if (!(measurementInfo.run && measurementInfo.stop)) {
        continue;
      }
      await this[measurementInfo.stop](measurementName);
    }
  }

  async finalize() {
    for (let measurementName in this.measurementMap) {
      let measurementInfo = this.measurementMap[measurementName];
      if (!(measurementInfo.run && measurementInfo.finalize)) {
        continue;
      }
      await this[measurementInfo.finalize](measurementName);
    }
  }
}

let supportMeasurementObj;
async function initializeMeasurements(
  context,
  commands,
  measureCPU,
  measurePower,
  measureTime
) {
  if (!supportMeasurementObj) {
    supportMeasurementObj = new SupportMeasurements(
      context,
      commands,
      measureCPU,
      measurePower,
      measureTime
    );
  }

  await supportMeasurementObj.initialize();
}

async function startMeasurements(context, commands) {
  if (!supportMeasurementObj) {
    throw new Error(
      "initializeMeasurements must be called before startMeasurements"
    );
  }

  await supportMeasurementObj.reset(context, commands);
  await supportMeasurementObj.start();
}

async function stopMeasurements() {
  if (!supportMeasurementObj) {
    throw new Error(
      "initializeMeasurements must be called before stopMeasurements"
    );
  }
  await supportMeasurementObj.stop();
}

async function finalizeMeasurements() {
  if (!supportMeasurementObj) {
    throw new Error(
      "initializeMeasurements must be called before finalizeMeasurements"
    );
  }
  await supportMeasurementObj.finalize();
}

module.exports = {
  SupportMeasurements,
  initializeMeasurements,
  startMeasurements,
  stopMeasurements,
  finalizeMeasurements,
};
