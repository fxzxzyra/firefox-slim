/* Any copyright is dedicated to the Public Domain.
 * https://creativecommons.org/publicdomain/zero/1.0/ */

"use strict";

add_task(function testModifierOrder() {
  const bundle = Services.strings.createBundle(
    "chrome://global-platform/locale/platformKeys.properties"
  );
  const modifier = key =>
    bundle.GetStringFromName(key) +
    bundle.GetStringFromName("MODIFIER_SEPARATOR");
  const control = modifier("VK_CONTROL");
  const alt = modifier("VK_ALT");
  const shift = modifier("VK_SHIFT");
  const meta = modifier("VK_COMMAND_OR_WIN");

  for (const modifiers of [
    "meta,alt,control,shift",
    "shift,control,alt,meta",
  ]) {
    is(
      ShortcutUtils.getModifierString(modifiers),
      meta + shift + alt + control,
      "Modifier order is independent of the key attribute order"
    );
  }
  is(
    ShortcutUtils.getModifierString("accel,shift,alt,control"),
    control + shift + alt + control,
    "The accelerator uses Control"
  );
  is(
    ShortcutUtils.getModifierString("shift,access"),
    alt + shift,
    "The access modifier uses Alt"
  );
});

add_task(function testSystemActions() {
  for (const [key, modifiers, action] of [
    ["TAB", { ctrlKey: true }, "CYCLE_TABS"],
    ["TAB", { ctrlKey: true, shiftKey: true }, "CYCLE_TABS"],
    ["PAGE_UP", { ctrlKey: true }, "PREVIOUS_TAB"],
    ["PAGE_DOWN", { ctrlKey: true }, "NEXT_TAB"],
    ["PAGE_UP", { ctrlKey: true, shiftKey: true }, "MOVE_TAB_BACKWARD"],
    ["PAGE_DOWN", { ctrlKey: true, shiftKey: true }, "MOVE_TAB_FORWARD"],
    ["F4", { ctrlKey: true }, "CLOSE_TAB"],
    ["F7", {}, "TOGGLE_CARET_BROWSING"],
    ["F7", { shiftKey: true }, null],
    ["F4", { ctrlKey: true, shiftKey: true }, null],
    ["LEFT", { metaKey: true, altKey: true }, null],
    ["RIGHT", { metaKey: true, altKey: true }, null],
  ]) {
    const event = new KeyboardEvent("keydown", {
      keyCode: KeyEvent[`DOM_VK_${key}`],
      ...modifiers,
    });
    is(
      ShortcutUtils.getSystemActionForEvent(event),
      action ? ShortcutUtils[action] : null,
      `${key} with ${JSON.stringify(modifiers)} selects the expected action`
    );
  }

  for (const key of ["TAB", "PAGE_UP", "PAGE_DOWN", "F4"]) {
    for (const modifier of ["altKey", "metaKey"]) {
      const event = new KeyboardEvent("keydown", {
        keyCode: KeyEvent[`DOM_VK_${key}`],
        ctrlKey: true,
        [modifier]: true,
      });
      is(
        ShortcutUtils.getSystemActionForEvent(event),
        null,
        `${modifier} prevents the Control+${key} action`
      );
    }
  }
});
