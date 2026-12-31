/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

import { loadConfig, loadCsf } from "@storybook/csf-tools";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const widgets = fileURLToPath(
  new URL("../../../../toolkit/content/widgets/", import.meta.url)
);
const bugIds = JSON.parse(
  fs.readFileSync(new URL("data/bug-ids.json", import.meta.url), "utf8")
);

function componentStatus(relativePath) {
  const fileName = path.join(widgets, relativePath);
  const source = fs.readFileSync(fileName, "utf8");
  const csf = loadCsf(source, { fileName, makeTitle: title => title }).parse();
  const index = csf.indexInputs.findIndex(
    input => input.exportName === "Default"
  );
  const story = csf.stories[index < 0 ? 0 : index];
  const config = loadConfig(source, { fileName }).parse();
  const statusPath = ["parameters", "status"];
  const widgetStatus =
    config.getFieldNode([...statusPath, "type"])?.value ??
    config.getFieldNode(statusPath)?.value ??
    "unknown";
  const component = relativePath.split(path.sep)[0];
  const bugId = bugIds[component];
  return {
    component,
    status: widgetStatus,
    storyId: story.id,
    sourceUrl: `https://searchfox.org/firefox-main/source/toolkit/content/widgets/${encodeURIComponent(component)}`,
    bugUrl: bugId
      ? `https://bugzilla.mozilla.org/show_bug.cgi?id=${bugId}`
      : "",
  };
}

const components = fs
  .readdirSync(widgets, { recursive: true })
  .filter(file => file.endsWith(".stories.mjs"))
  .map(componentStatus)
  .sort((a, b) => a.component.localeCompare(b.component));

fs.writeFileSync(
  new URL("components.json", import.meta.url),
  JSON.stringify(components, null, 2) + "\n"
);
