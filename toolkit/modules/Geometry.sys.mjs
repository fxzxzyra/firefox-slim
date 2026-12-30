/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

export class Point {
  constructor(x, y) {
    this.x = x;
    this.y = y;
  }
}

// Keep the four edges as own properties for find results sent over IPC.
export class Rect {
  constructor(x, y, width, height) {
    this.left = x;
    this.top = y;
    this.right = x + width;
    this.bottom = y + height;
  }

  static fromRect({ left, top, right, bottom }) {
    return new Rect(left, top, right - left, bottom - top);
  }

  get x() {
    return this.left;
  }
  get y() {
    return this.top;
  }
  get width() {
    return this.right - this.left;
  }
  get height() {
    return this.bottom - this.top;
  }

  isEmpty() {
    return this.left >= this.right || this.top >= this.bottom;
  }

  equals(other) {
    return (
      other != null &&
      ((this.isEmpty() && other.isEmpty()) ||
        (this.top == other.top &&
          this.left == other.left &&
          this.bottom == other.bottom &&
          this.right == other.right))
    );
  }

  center() {
    if (this.isEmpty()) {
      throw new Error("Empty rectangles do not have centers");
    }
    return new Point(this.left + this.width / 2, this.top + this.height / 2);
  }

  translate(x, y) {
    this.left += x;
    this.right += x;
    this.top += y;
    this.bottom += y;

    return this;
  }

  union(other) {
    return Rect.fromRect(this).expandToContain(other);
  }

  contains(other) {
    if (other.isEmpty()) {
      return true;
    }
    if (this.isEmpty()) {
      return false;
    }

    return (
      other.left >= this.left &&
      other.right <= this.right &&
      other.top >= this.top &&
      other.bottom <= this.bottom
    );
  }

  intersects(other) {
    return (
      Math.max(this.left, other.left) < Math.min(this.right, other.right) &&
      Math.max(this.top, other.top) < Math.min(this.bottom, other.bottom)
    );
  }

  expandToContain(other) {
    if (this.isEmpty()) {
      this.left = other.left;
      this.top = other.top;
      this.right = other.right;
      this.bottom = other.bottom;
    } else if (!other.isEmpty()) {
      this.left = Math.min(this.left, other.left);
      this.top = Math.min(this.top, other.top);
      this.right = Math.max(this.right, other.right);
      this.bottom = Math.max(this.bottom, other.bottom);
    }
    return this;
  }

  inflateFixed(fixed) {
    this.left -= fixed;
    this.right += fixed;
    this.top -= fixed;
    this.bottom += fixed;
    return this;
  }
}
