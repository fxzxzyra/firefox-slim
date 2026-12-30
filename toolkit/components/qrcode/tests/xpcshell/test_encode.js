/* Any copyright is dedicated to the Public Domain.
   http://creativecommons.org/publicdomain/zero/1.0/ */
"use strict";

const { encodeToMatrix } = ChromeUtils.importESModule(
  "moz-src:///toolkit/components/qrcode/encoder.mjs"
);

add_task(function test_matrix() {
  const { matrix, dotCount } = encodeToMatrix("HELLO", "L");
  Assert.equal(dotCount, 21);
  Assert.equal(matrix.length, dotCount);
  for (const row of matrix) {
    Assert.equal(row.length, dotCount);
    Assert.ok(row.every(dot => typeof dot == "boolean"));
  }
  Assert.ok(matrix[0][0], "The finder pattern has a dark outer border");
  Assert.ok(!matrix[1][1], "A light ring separates the border from the center");
  Assert.ok(matrix[2][2], "The center of the finder pattern is dark");
});

add_task(function test_version_capacity() {
  // Version 10 at level M fits 213 bytes with a 16-bit length field.
  Assert.equal(encodeToMatrix("a".repeat(213), "M").dotCount, 57);
  Assert.equal(encodeToMatrix("a".repeat(214), "M").dotCount, 61);
});
