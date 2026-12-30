/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this file,
 * You can obtain one at http://mozilla.org/MPL/2.0/. */

import { jsesc } from "resource://gre/modules/third_party/jsesc/jsesc.mjs";

export var CanonicalJSON = {
  /**
   * Return the canonical JSON form of the passed source, sorting all the object
   * keys recursively. Note that this method will cause an infinite loop if
   * cycles exist in the source (bug 1265357).
   *
   * @param source
   *        The elements to be serialized.
   *
   * The output will have all unicode chars escaped with the unicode codepoint
   * as lowercase hexadecimal.
   *
   * @example
   * CanonicalJSON.stringify(listOfRecords);
   */
  stringify: function stringify(source) {
    if (Array.isArray(source)) {
      const items = source.map(item =>
        item === undefined ? "null" : stringify(item)
      );
      return "[" + items.join(",") + "]";
    }

    if (Object.is(source, -0)) {
      return "-0";
    }

    if (typeof source !== "object" || source === null) {
      return jsesc(source, { lowercaseHex: true, json: true });
    }

    const members = [];
    for (const key of Object.keys(source).sort()) {
      const value = source[key];
      if (value === undefined) {
        continue;
      }
      const jsonValue = value && value.toJSON ? value.toJSON() : value;
      members.push(stringify(key) + ":" + stringify(jsonValue));
    }
    return "{" + members.join(",") + "}";
  },
};
