/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

const os = require("os");

class SupportMeasurements {
  constructor(context, commands, measureCPU, measureTime) {
    this.context = context;
    this.commands = commands;

    this.measurementMap = {
      cpuTime: {
        run: measureCPU,
        start: "_startMeasureCPU",
        stop: "_stopMeasureCPU",
      },
      "wallclock-for-tracking-only": {
        run: measureTime,
        start: "_startMeasureTime",
        stop: "_stopMeasureTime",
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
    this.context = context;
    this.commands = commands;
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
}

let supportMeasurementObj;
function initializeMeasurements(context, commands, measureCPU, measureTime) {
  if (!supportMeasurementObj) {
    supportMeasurementObj = new SupportMeasurements(
      context,
      commands,
      measureCPU,
      measureTime
    );
  }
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

module.exports = {
  SupportMeasurements,
  initializeMeasurements,
  startMeasurements,
  stopMeasurements,
};
