/* Any copyright is dedicated to the Public Domain.
 * http://creativecommons.org/publicdomain/zero/1.0/ */

"use strict";

const consts = {
  // The following constants specify the default key combinations for various
  // commands. They must be updated if these change in future.
  // key_gotoHistory
  historyDisplay: "Ctrl+H",
  historyModifiers: "accel",
  historyOptions: { accelKey: true, shiftKey: false },
  // key_openDownloads
  downloadsDisplay: "Ctrl+Shift+Y",
  // key_newNavigator
  newWindowDisplay: "Ctrl+N",
  // goBackKb
  backDisplay: "Alt+Left Arrow",
  backArgs: ["KEY_ArrowLeft", { accelKey: false, altKey: true }],
  // key_paste
  pasteDisplay: "Ctrl+V",

  // The following unused* constants specify a key combination which is unused by
  // default. This will need to be updated if this key combination is assigned to
  // something by default in future.
  unusedModifiers: "accel,shift",
  unusedOptions: { accelKey: true, shiftKey: true },
  unusedKey: "Q",
  unusedModifiersDisplay: "Ctrl+Shift+",
  unusedModifiersArgs: ["KEY_Shift", { accelKey: true }],

  // AltGr can produce a character different from the key's label. Upper
  // casing "µ" (U+00B5) gives "Μ" (U+039C), so the key code must be used.
  remappedArgs: [
    "µ",
    {
      accelKey: true,
      altKey: true,
      altGraphKey: true,
      shiftKey: true,
      keyCode: KeyEvent.DOM_VK_M,
    },
  ],
  remappedDisplay: "Ctrl+Shift+Alt+M",

  // With Shift held, a digit key produces punctuation rather than the digit,
  // so record the character produced with AltGr instead of the key code.
  remappedDigitArgs: [
    "€",
    {
      accelKey: true,
      altKey: true,
      altGraphKey: true,
      shiftKey: true,
      keyCode: KeyEvent.DOM_VK_2,
    },
  ],
  remappedDigitDisplay: "Ctrl+Shift+Alt+€",

  // A key whose character takes two UTF-16 code units but is one character
  // as the user sees it: the Hebrew letter shin with a dagesh, U+05E9 U+05BC.
  twoCodeUnitArgs: ["\u05E9\u05BC", { accelKey: true, shiftKey: true }],
  twoCodeUnitDisplay: "Ctrl+Shift+\u05E9\u05BC",
};
consts.unusedDisplay = `${consts.unusedModifiersDisplay}${consts.unusedKey}`;
