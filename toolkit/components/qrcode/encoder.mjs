/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

import { qrcode } from "moz-src:///third_party/js/qrcode/qrcode.mjs";

/**
 * Encode a message as a square matrix of dark and light modules.
 *
 * @param {string} message
 * @param {string} level - Error correction level ("L", "M", "Q", or "H").
 * @returns {{ matrix: boolean[][], dotCount: number }}
 */
export function encodeToMatrix(message, level) {
  // Reject oversized input before the encoder tries all 40 versions.
  // Version 40 at level L holds at most 2953 bytes in byte mode.
  if (message.length > 2953) {
    throw new Error("Message too large");
  }

  // Version 0 lets the encoder account for the variable-width length field.
  const encoder = new qrcode(0, level);
  encoder.addData(message);
  encoder.make();

  const dotCount = encoder.getModuleCount();
  const matrix = [];
  for (let row = 0; row < dotCount; row++) {
    matrix[row] = [];
    for (let col = 0; col < dotCount; col++) {
      matrix[row][col] = encoder.isDark(row, col);
    }
  }
  return { matrix, dotCount };
}
