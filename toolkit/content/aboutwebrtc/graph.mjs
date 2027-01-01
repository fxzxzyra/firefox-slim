/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

function compStyle(property) {
  return getComputedStyle(window.document.body).getPropertyValue(property);
}

function toHumanReadable(num, fpDecimals) {
  const prefixes = ["", "k", "M", "G", "T", "P", "E", "Z", "Y", "R", "Q"];
  let index = 0;
  while (Math.abs(num) >= 1000 && index < prefixes.length - 1) {
    num /= 1000;
    index++;
  }
  return num.toFixed(fpDecimals) + prefixes[index];
}

export function drawGraph(series, stopTime) {
  const { config, subKey: title } = series;
  // For some (remote) graphs data comes in slowly.
  // Those graphs can be larger to show trends.
  const { histSecs } = config;
  const width = (histSecs > 30 ? histSecs / 3 : 15) * 20;
  const height = 100;
  const startTime = stopTime - histSecs * 1000;
  // Get a bit more history for averages (20%)
  let dataSet = series.getDataSetSince(startTime - histSecs * 200);
  const bgColor = compStyle("--background-color-canvas");
  const mkSvgElem = type =>
    document.createElementNS("http://www.w3.org/2000/svg", type);
  const svgText = (x, y, text, color, subclass) => {
    const txt = mkSvgElem("text");
    txt.setAttribute("x", x);
    txt.setAttribute("y", y);
    txt.setAttribute("stroke", bgColor);
    txt.setAttribute("fill", color);
    txt.setAttribute("paint-order", "stroke");
    txt.textContent = text;
    txt.classList.add(`graph-text-${subclass}`);
    return txt;
  };
  const svg = mkSvgElem("svg");
  svg.setAttribute("viewBox", `0 0 ${width} ${height}`);
  svg.setAttribute("version", "1.1");
  svg.setAttribute("width", width);
  svg.setAttribute("height", height);
  svg.classList.add("svg-graph");
  const rect = mkSvgElem("rect");
  rect.setAttribute("fill", bgColor);
  rect.setAttribute("width", width);
  rect.setAttribute("height", height);
  svg.appendChild(rect);

  if (config.toRate) {
    dataSet = dataSet.toRateDataSet();
  }

  let timeFilter = ({ time }) => time >= startTime && time <= stopTime;

  let avgDataSet = { dataPoints: [] };
  if (!config.noAvg) {
    avgDataSet = dataSet.toRollingAverageDataSet(config.avgPoints);
  }

  let filtered = dataSet.filter(timeFilter);

  let range = filtered.dataRange();
  if (range === undefined) {
    return svg;
  }
  let { min: rangeMin, max: rangeMax } = range;

  // Adjust the _display_ range to lift flat lines towards the center
  if (rangeMin == rangeMax) {
    rangeMin = rangeMin - 1;
    rangeMax = rangeMax + 1;
  }
  const yFactor = (height - 26) / (1 + rangeMax - rangeMin);
  const yPos = ({ value }) => height - 1 - (value - rangeMin) * yFactor - 13;
  const xFactor = width / (1 + stopTime - startTime);
  const xPos = ({ time }) => (time - startTime) * xFactor;

  const toPathStr = dataPoints =>
    dataPoints
      .map(
        (datum, index) => `${index ? "L" : "M"}${xPos(datum)} ${yPos(datum)}`
      )
      .join(" ");
  const valuePath = mkSvgElem("path");
  valuePath.setAttribute("d", toPathStr(filtered.dataPoints));
  valuePath.setAttribute("stroke", "grey");
  valuePath.setAttribute("fill", "none");
  svg.appendChild(valuePath);

  const avgPath = mkSvgElem("path");
  avgPath.setAttribute("d", toPathStr(avgDataSet.dataPoints));
  avgPath.setAttribute("stroke", "green");
  avgPath.setAttribute("fill", "none");
  svg.appendChild(avgPath);
  const fixed = num => num.toFixed(config.fixedPointDecimals);
  const formatValue = value =>
    config.toHuman
      ? toHumanReadable(value, config.fixedPointDecimals)
      : fixed(value);

  // Draw rolling average text
  avgDataSet.dataPoints.slice(-1).forEach(({ value }) => {
    svg.appendChild(
      svgText(5, height - 4, `AVG: ${formatValue(value)}`, "green", "avg")
    );
  });

  // Draw title text
  if (title) {
    svg.appendChild(
      svgText(
        5,
        12,
        `${title}${config.toRate ? "/s" : ""}`,
        compStyle("--text-color"),
        "title"
      )
    );
  }

  // Draw max value text
  const maxText = svgText(
    width - 5,
    12,
    `Max: ${formatValue(range.max)}`,
    "grey",
    "max"
  );
  maxText.setAttribute("text-anchor", "end");
  svg.appendChild(maxText);

  // Draw min value text
  const minText = svgText(
    width - 5,
    height - 4,
    `Min: ${formatValue(range.min)}`,
    "grey",
    "min"
  );
  minText.setAttribute("text-anchor", "end");
  svg.appendChild(minText);
  return svg;
}
