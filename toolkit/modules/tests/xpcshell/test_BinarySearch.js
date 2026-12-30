/* Any copyright is dedicated to the Public Domain.
 * http://creativecommons.org/publicdomain/zero/1.0/ */

const { BinarySearch } = ChromeUtils.importESModule(
  "resource://gre/modules/BinarySearch.sys.mjs"
);

function run_test() {
  // empty array
  check([], 1, 0);

  // one-element array
  check([2], 2, 0);
  check([2], 1, 0);
  check([2], 3, 1);

  // two-element array
  check([2, 4], 2, 0);
  check([2, 4], 4, 1);
  check([2, 4], 1, 0);
  check([2, 4], 3, 1);
  check([2, 4], 5, 2);

  // three-element array
  check([2, 4, 6], 2, 0);
  check([2, 4, 6], 4, 1);
  check([2, 4, 6], 6, 2);
  check([2, 4, 6], 1, 0);
  check([2, 4, 6], 3, 1);
  check([2, 4, 6], 5, 2);
  check([2, 4, 6], 7, 3);

  // duplicates
  check([2, 2], 2, 0);
  check([2, 2], 1, 0);
  check([2, 2], 3, 2);

  // duplicates on the left
  check([2, 2, 4], 2, 1);
  check([2, 2, 4], 4, 2);
  check([2, 2, 4], 1, 0);
  check([2, 2, 4], 3, 2);
  check([2, 2, 4], 5, 3);

  // duplicates on the right
  check([2, 4, 4], 2, 0);
  check([2, 4, 4], 4, 1);
  check([2, 4, 4], 1, 0);
  check([2, 4, 4], 3, 1);
  check([2, 4, 4], 5, 3);

  // duplicates in the middle
  check([2, 4, 4, 6], 2, 0);
  check([2, 4, 4, 6], 4, 1);
  check([2, 4, 4, 6], 6, 3);
  check([2, 4, 4, 6], 1, 0);
  check([2, 4, 4, 6], 3, 1);
  check([2, 4, 4, 6], 5, 3);
  check([2, 4, 4, 6], 7, 4);

  // duplicates all around
  check([2, 2, 4, 4, 6, 6], 2, 0);
  check([2, 2, 4, 4, 6, 6], 4, 2);
  check([2, 2, 4, 4, 6, 6], 6, 4);
  check([2, 2, 4, 4, 6, 6], 1, 0);
  check([2, 2, 4, 4, 6, 6], 3, 2);
  check([2, 2, 4, 4, 6, 6], 5, 4);
  check([2, 2, 4, 4, 6, 6], 7, 6);
}

function check(array, target, expectedIdx) {
  Assert.equal(BinarySearch.insertionIndexOf(cmp, array, target), expectedIdx);
}

function cmp(num1, num2) {
  return num1 - num2;
}
