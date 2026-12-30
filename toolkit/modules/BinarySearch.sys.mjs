/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this file,
 * You can obtain one at http://mozilla.org/MPL/2.0/. */

export var BinarySearch = Object.freeze({
  /**
   * Finds an insertion point that keeps the array sorted. If multiple elements
   * compare equal, the result can be any of their indices.
   *
   * @param  {(a: any, b: any) => number} comparator
   *         A function that takes two arguments and compares them, returning a
   *         negative number if the first should be ordered before the second,
   *         zero if the first and second have the same ordering, or a positive
   *         number if the second should be ordered before the first.  The first
   *         argument is always `target`, and the second argument is a value
   *         from the array.
   * @param  {Array} array
   *         An array whose elements are ordered by `comparator`.
   * @param  {any} target
   *         The value to search for.
   * @returns {integer} The insertion index.
   */
  insertionIndexOf(comparator, array, target) {
    let low = 0;
    let high = array.length - 1;
    while (low <= high) {
      let mid = (low + high) >> 1;
      let cmp = comparator(target, array[mid]);
      if (cmp == 0) {
        return mid;
      }
      if (cmp < 0) {
        high = mid - 1;
      } else {
        low = mid + 1;
      }
    }
    return low;
  },
});
