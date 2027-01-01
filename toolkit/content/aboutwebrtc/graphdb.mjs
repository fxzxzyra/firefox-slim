/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

const CHECK_RTC_STATS_COLLECTION = [
  "inboundRtpStreamStats",
  "outboundRtpStreamStats",
  "remoteInboundRtpStreamStats",
  "remoteOutboundRtpStreamStats",
];

const DEFAULT_PROPS = {
  avgPoints: 10,
  histSecs: 15,
  toRate: false,
  noAvg: false,
  fixedPointDecimals: 2,
  toHuman: false,
};

const REMOTE_RTP_PROPS = { avgPoints: 2, histSecs: 90 };
const GRAPH_KEYS = {
  "inbound-rtp": {
    framesPerSecond: {},
    packetsReceived: { toRate: true },
    packetsLost: { toRate: true },
    jitter: { fixedPointDecimals: 4 },
  },
  "remote-inbound-rtp": {
    roundTripTime: REMOTE_RTP_PROPS,
    packetsReceived: { ...REMOTE_RTP_PROPS, toRate: true },
  },
  "outbound-rtp": {
    packetsSent: { toRate: true },
    framesSent: { toRate: true },
    frameHeight: { noAvg: true },
    frameWidth: { noAvg: true },
    nackCount: {},
    pliCount: {},
    firCount: {},
  },
  "remote-outbound-rtp": {
    bytesSent: { ...REMOTE_RTP_PROPS, toHuman: true, toRate: true },
    packetsSent: { ...REMOTE_RTP_PROPS, toRate: true },
  },
};

// Sliding window iterator of size n (where: n >= 1) over the array.
// Only returns full windows.
// eachN(['a','b','c','d','e'], 3) will yield the following values:
//   ['a','b','c'], ['b','c','d'], and ['c','d','e']
function* eachN(array, n) {
  for (let i = 0; i + n <= array.length; i++) {
    yield array.slice(i, i + n);
  }
}

//
// A subset of the graph data
//
class GraphDataSet {
  constructor(dataPoints) {
    this.dataPoints = dataPoints;
  }

  // Return a new data set that has been filtered
  filter = fn => new GraphDataSet(this.dataPoints.filter(fn));

  // The range of values in the set or undefined if the set is empty
  dataRange = () =>
    this.dataPoints.reduce(
      ({ min, max }, { value }) => ({
        min: Math.min(min, value),
        max: Math.max(max, value),
      }),
      this.dataPoints.length
        ? { min: this.dataPoints[0].value, max: this.dataPoints[0].value }
        : undefined
    );

  // Get the rates between points. By definition the rates will have
  // one fewer data points.
  toRateDataSet = () =>
    new GraphDataSet(
      [...eachN(this.dataPoints, 2)].map(([a, b]) => ({
        // Time mid point
        time: (b.time + a.time) / 2,
        value: ((b.value - a.value) * 1000) / (b.time - a.time),
      }))
    );

  average = samples =>
    samples.reduce(
      ({ time, value }, { time: t, value: v }) => ({
        time: time + t / samples.length,
        value: value + v / samples.length,
      }),
      { time: 0, value: 0 }
    );

  toRollingAverageDataSet = sampleSize =>
    new GraphDataSet([...eachN(this.dataPoints, sampleSize)].map(this.average));
}

class GraphData {
  constructor(subKey, config) {
    this.subKey = subKey;
    this.data = [];
    this.config = { ...DEFAULT_PROPS, ...config };
  }

  setValueForTime(time, value) {
    // Keep twice the window size for average computation.
    const cutoff = time - this.config.histSecs * 2000;
    this.data = this.data.filter(
      point => point.time > cutoff && point.time !== time
    );
    this.data.push({ time, value });
  }

  getDataSetSince(time) {
    return new GraphDataSet(this.data.filter(point => point.time > time));
  }
}

class GraphDb {
  #streams = new Map();

  insertReportData(report) {
    if (report.timestamp === this.lastReportTimestamp) {
      return;
    }
    this.lastReportTimestamp = report.timestamp;
    for (const listName of CHECK_RTC_STATS_COLLECTION) {
      for (const stats of report[listName] ?? []) {
        let stream = this.#streams.get(stats.id);
        for (const [key, config] of Object.entries(
          GRAPH_KEYS[stats.type] ?? {}
        )) {
          if (stats[key] === undefined) {
            continue;
          }
          if (!stream) {
            stream = Object.create(null);
            this.#streams.set(stats.id, stream);
          }
          const series = (stream[key] ??= new GraphData(key, config));
          series.setValueForTime(stats.timestamp, stats[key]);
        }
      }
    }
  }

  getGraphDataById(id) {
    const stream = this.#streams.get(id);
    return stream ? Object.values(stream) : [];
  }
}

export { GraphDb };
