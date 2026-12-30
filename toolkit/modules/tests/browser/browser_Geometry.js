/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

const { Rect } = ChromeUtils.importESModule(
  "resource://gre/modules/Geometry.sys.mjs"
);

add_task(function testGetDimensions() {
  const r = new Rect(5, 10, 100, 50);
  Assert.equal(r.left, 5, "rect has correct left value");
  Assert.equal(r.top, 10, "rect has correct top value");
  Assert.equal(r.right, 105, "rect has correct right value");
  Assert.equal(r.bottom, 60, "rect has correct bottom value");
  Assert.equal(r.width, 100, "rect has correct width value");
  Assert.equal(r.height, 50, "rect has correct height value");
  Assert.equal(r.x, 5, "rect has correct x value");
  Assert.equal(r.y, 10, "rect has correct y value");
});

add_task(function testIsEmpty() {
  let r = new Rect(0, 0, 0, 10);
  ok(r.isEmpty(), "rect with nonpositive width is empty");
  r = new Rect(0, 0, 10, 0);
  ok(r.isEmpty(), "rect with nonpositive height is empty");
  r = new Rect(0, 0, 10, 10);
  ok(!r.isEmpty(), "rect with positive dimensions is not empty");
});

add_task(function testExpandToContain() {
  let r1 = new Rect(10, 10, 100, 100);
  let r2 = new Rect(50, 50, 100, 100);
  r1.expandToContain(r2);
  ok(
    r1.equals(new Rect(10, 10, 140, 140)),
    "correct expandToContain on intersecting rectangles"
  );

  r1 = new Rect(10, 10, 100, 100);
  r2 = new Rect(120, 120, 100, 100);
  r1.expandToContain(r2);
  ok(
    r1.equals(new Rect(10, 10, 210, 210)),
    "correct expandToContain on non-intersecting rectangles"
  );

  r1 = new Rect(10, 10, 100, 100);
  r2 = new Rect(0, 0, 0, 0);
  r1.expandToContain(r2);
  ok(
    r1.equals(new Rect(10, 10, 100, 100)),
    "expandToContain of rect and empty is rect"
  );

  r1 = new Rect(10, 10, 0, 0);
  r2 = new Rect(0, 0, 0, 0);
  r1.expandToContain(r2);
  ok(r1.isEmpty(), "expandToContain of empty and empty is empty");
});

add_task(function testWindowPlacement() {
  const screen = new Rect(-100, 0, 100, 100);
  const windowRect = new Rect(-50, 0, 50, 50);
  ok(screen.contains(windowRect), "A window can sit flush against the screen");
  const center = windowRect.center();
  Assert.equal(center.x, -25);
  Assert.equal(center.y, 25);
  const adjacent = new Rect(-100, 0, 50, 50);
  ok(!windowRect.intersects(adjacent), "Touching edges do not overlap");
  adjacent.translate(0.5, 0);
  ok(windowRect.intersects(adjacent), "A fractional overlap counts");
  ok(!windowRect.intersects(new Rect(-20, 10, 0, 5)), "Empty area");
});

add_task(function testFindResultTranslation() {
  const edges = { left: 1, top: 3, right: 6, bottom: 10 };
  const result = Rect.fromRect(edges).translate(-2, 0.5);
  ok(result.equals(new Rect(-1, 3.5, 5, 7)), "Translation preserves size");
  Assert.equal(edges.left, 1, "The source stays in frame coordinates");
});

add_task(function testScreenshotBounds() {
  const first = new Rect(5, 5, 10, 10);
  first.inflateFixed(2);
  const bounds = first.union(new Rect(25, 10, 8, 4));
  ok(bounds.equals(new Rect(3, 3, 30, 14)), "Bounds include both regions");
  ok(first.equals(new Rect(3, 3, 14, 14)), "The padded crop is unchanged");
});
