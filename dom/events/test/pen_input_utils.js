/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

async function promisePenDrag(target, x, y, deltaX, deltaY, properties = {}) {
  const win = target.ownerDocument.defaultView;
  const rect = target.getBoundingClientRect();
  const steps = Math.max(Math.abs(deltaX), Math.abs(deltaY));
  const positions = [{ x, y }];
  for (let i = 1; i < steps; i++) {
    positions.push({
      x: x + (i * deltaX) / steps,
      y: y + (i * deltaY) / steps,
    });
  }
  positions.push({ x: x + deltaX, y: y + deltaY });
  for (let i = 0; i <= positions.length; i++) {
    const point = positions[Math.min(i, positions.length - 1)];
    let type = "touchmove";
    if (i === 0) {
      type = "touchstart";
    } else if (i === positions.length) {
      type = "touchend";
    }
    synthesizeTouchAtPoint(
      rect.left + point.x,
      rect.top + point.y,
      {
        type,
        mozInputSource: "pen",
        asyncEnabled: true,
        force: i === positions.length ? 0 : (properties.pressure ?? 1),
        tiltX: properties.tiltX,
        tiltY: properties.tiltY,
        twist: properties.twist,
      },
      win
    );
  }
  await promiseApzFlushedRepaints();
}
