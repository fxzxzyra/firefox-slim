/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

const path = require("path");
const [prefixMap, aliasMap, sourceMap] = require("./chrome-map.js");
const projectRoot = path.resolve(__dirname, "../../../../");

function rewriteChromeUri(uri) {
  if (uri in aliasMap) {
    return rewriteChromeUri(aliasMap[uri]);
  }
  for (const [prefix, directories] of Object.entries(prefixMap)) {
    if (!uri.startsWith(prefix)) {
      continue;
    }
    const relativePath = uri.slice(prefix.length);
    for (const directory of directories) {
      const base = directory.endsWith("/") ? directory : directory + "/";
      const entry = sourceMap[base + relativePath];
      if (entry) {
        return entry[0];
      }
    }
  }
  return "";
}

function rewriteMozSrcUri(uri) {
  if (!uri.startsWith("moz-src:///")) {
    return "";
  }
  const relativePath = uri.replace(/^moz-src:\/\/\//, "");
  const resolvedPath = path.resolve(projectRoot, relativePath);
  if (!resolvedPath.startsWith(projectRoot + path.sep)) {
    return "";
  }
  return resolvedPath;
}

module.exports = {
  rewriteChromeUri,
  rewriteMozSrcUri,
};
