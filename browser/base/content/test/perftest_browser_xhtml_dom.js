/* Any copyright is dedicated to the Public Domain.
 * https://creativecommons.org/publicdomain/zero/1.0/ */

"use strict";

/* global module */
async function test(context, commands) {
  await context.selenium.driver.setContext("chrome");
  let data = await context.selenium.driver.executeAsyncScript(function () {
    let callback = arguments[arguments.length - 1];
    let lightDOM = document.querySelectorAll("*");
    let idElements = [];
    let elementsWithoutIDs = Object.create(null);
    for (let node of lightDOM) {
      if (node.id) {
        idElements.push(node.id);
      } else {
        let name = node.localName;
        elementsWithoutIDs[name] = (elementsWithoutIDs[name] || 0) + 1;
      }
    }

    // Recursively explore shadow DOM:
    function countElements(elements) {
      let count = elements.length;
      for (let node of elements) {
        let root = node.openOrClosedShadowRoot;
        if (root) {
          count += countElements(root.querySelectorAll("*"));
        }
      }
      return count;
    }

    callback({
      counts: {
        panelMenuCount: document.querySelectorAll(
          "panel,menupopup,popup,popupnotification"
        ).length,
        lightDOMCount: lightDOM.length,
        totalDOMCount: countElements(lightDOM),
      },
      idElements,
      elementsWithoutIDs,
    });
  });

  for (let id of data.idElements.sort()) {
    console.log(id);
  }
  console.log("Elements without ids:");
  for (let [localName, count] of Object.entries(data.elementsWithoutIDs)) {
    console.log(count.toString().padStart(4) + " " + localName);
  }
  console.log(data.counts);
  await context.selenium.driver.setContext("content");
  await commands.measure.start("data:text/html,BrowserDOM");
  commands.measure.addObject(data.counts);
}

module.exports = {
  test,
  owner: "Browser Front-end team",
  name: "Dom-size",
  description: "Measures the size of the DOM",
  supportedBrowsers: ["Desktop"],
  supportedPlatforms: ["Linux"],
};
