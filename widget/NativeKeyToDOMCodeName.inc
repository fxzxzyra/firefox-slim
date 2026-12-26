/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this file,
 * You can obtain one at http://mozilla.org/MPL/2.0/. */

/**
 * This header file defines code mapping between GDK hardware keycodes and DOM
 * code name indices. You must define NS_NATIVE_KEY_TO_DOM_CODE_NAME_INDEX macro
 * before include this.
 *
 * It must have two arguments, (aNativeKey, aCodeNameIndex).
 * aNativeKey is the hardware_keycode of a GDKEvent.
 * aCodeNameIndex is the widget::CodeNameIndex value.
 */

#define CODE_MAP_X11(aCPPCodeName, aNativeKey)     \
  NS_NATIVE_KEY_TO_DOM_CODE_NAME_INDEX(aNativeKey, \
                                       CODE_NAME_INDEX_##aCPPCodeName)

// Writing system keys
CODE_MAP_X11(Backquote, 0x0031)

CODE_MAP_X11(Backslash, 0x0033)

CODE_MAP_X11(Backspace, 0x0016)

CODE_MAP_X11(BracketLeft, 0x0022)

CODE_MAP_X11(BracketRight, 0x0023)

CODE_MAP_X11(Comma, 0x003B)

CODE_MAP_X11(Digit0, 0x0013)

CODE_MAP_X11(Digit1, 0x000A)

CODE_MAP_X11(Digit2, 0x000B)

CODE_MAP_X11(Digit3, 0x000C)

CODE_MAP_X11(Digit4, 0x000D)

CODE_MAP_X11(Digit5, 0x000E)

CODE_MAP_X11(Digit6, 0x000F)

CODE_MAP_X11(Digit7, 0x0010)

CODE_MAP_X11(Digit8, 0x0011)

CODE_MAP_X11(Digit9, 0x0012)

CODE_MAP_X11(Equal, 0x0015)

CODE_MAP_X11(IntlBackslash, 0x005E)

// X11: IntlHash's scan code is shared with "Backslash" key.

CODE_MAP_X11(IntlRo, 0x0061)

CODE_MAP_X11(IntlYen, 0x0084)

CODE_MAP_X11(KeyA, 0x0026)

CODE_MAP_X11(KeyB, 0x0038)

CODE_MAP_X11(KeyC, 0x0036)

CODE_MAP_X11(KeyD, 0x0028)

CODE_MAP_X11(KeyE, 0x001A)

CODE_MAP_X11(KeyF, 0x0029)

CODE_MAP_X11(KeyG, 0x002A)

CODE_MAP_X11(KeyH, 0x002B)

CODE_MAP_X11(KeyI, 0x001F)

CODE_MAP_X11(KeyJ, 0x002C)

CODE_MAP_X11(KeyK, 0x002D)

CODE_MAP_X11(KeyL, 0x002E)

CODE_MAP_X11(KeyM, 0x003A)

CODE_MAP_X11(KeyN, 0x0039)

CODE_MAP_X11(KeyO, 0x0020)

CODE_MAP_X11(KeyP, 0x0021)

CODE_MAP_X11(KeyQ, 0x0018)

CODE_MAP_X11(KeyR, 0x001B)

CODE_MAP_X11(KeyS, 0x0027)

CODE_MAP_X11(KeyT, 0x001C)

CODE_MAP_X11(KeyU, 0x001E)

CODE_MAP_X11(KeyV, 0x0037)

CODE_MAP_X11(KeyW, 0x0019)

CODE_MAP_X11(KeyX, 0x0035)

CODE_MAP_X11(KeyY, 0x001D)

CODE_MAP_X11(KeyZ, 0x0034)

CODE_MAP_X11(Minus, 0x0014)

CODE_MAP_X11(Period, 0x003C)

CODE_MAP_X11(Quote, 0x0030)

CODE_MAP_X11(Semicolon, 0x002F)

CODE_MAP_X11(Slash, 0x003D)

// Functional keys
CODE_MAP_X11(AltLeft, 0x0040)

CODE_MAP_X11(AltRight, 0x006C)

CODE_MAP_X11(CapsLock, 0x0042)

CODE_MAP_X11(ContextMenu, 0x0087)

CODE_MAP_X11(ControlLeft, 0x0025)

CODE_MAP_X11(ControlRight, 0x0069)

CODE_MAP_X11(Enter, 0x0024)

CODE_MAP_X11(MetaLeft, 0x0085)

CODE_MAP_X11(MetaRight, 0x0086)

CODE_MAP_X11(ShiftLeft, 0x0032)

CODE_MAP_X11(ShiftRight, 0x003E)

CODE_MAP_X11(Space, 0x0041)

CODE_MAP_X11(Tab, 0x0017)

// IME keys
CODE_MAP_X11(Convert, 0x0064)

CODE_MAP_X11(Lang1, 0x0082)

CODE_MAP_X11(Lang2, 0x0083)

CODE_MAP_X11(KanaMode, 0x0065)

CODE_MAP_X11(NonConvert, 0x0066)

// Control pad section
CODE_MAP_X11(Delete, 0x0077)

CODE_MAP_X11(End, 0x0073)

CODE_MAP_X11(Help, 0x0092)  // Help key on Sun keyboard

CODE_MAP_X11(Home, 0x006E)

CODE_MAP_X11(Insert, 0x0076)

CODE_MAP_X11(PageDown, 0x0075)

CODE_MAP_X11(PageUp, 0x0070)

// Arrow pad section
CODE_MAP_X11(ArrowDown, 0x0074)

CODE_MAP_X11(ArrowLeft, 0x0071)

CODE_MAP_X11(ArrowRight, 0x0072)

CODE_MAP_X11(ArrowUp, 0x006F)

// Numpad section
CODE_MAP_X11(NumLock, 0x004D)

CODE_MAP_X11(Numpad0, 0x005A)

CODE_MAP_X11(Numpad1, 0x0057)

CODE_MAP_X11(Numpad2, 0x0058)

CODE_MAP_X11(Numpad3, 0x0059)

CODE_MAP_X11(Numpad4, 0x0053)

CODE_MAP_X11(Numpad5, 0x0054)

CODE_MAP_X11(Numpad6, 0x0055)

CODE_MAP_X11(Numpad7, 0x004F)

CODE_MAP_X11(Numpad8, 0x0050)

CODE_MAP_X11(Numpad9, 0x0051)

CODE_MAP_X11(NumpadAdd, 0x0056)

CODE_MAP_X11(NumpadComma, 0x0081)

CODE_MAP_X11(NumpadDecimal, 0x005B)

CODE_MAP_X11(NumpadDivide, 0x006A)

CODE_MAP_X11(NumpadEnter, 0x0068)

CODE_MAP_X11(NumpadEqual, 0x007D)

CODE_MAP_X11(NumpadMultiply, 0x003F)

CODE_MAP_X11(NumpadSubtract, 0x0052)

// Function section
CODE_MAP_X11(Escape, 0x0009)

CODE_MAP_X11(F1, 0x0043)

CODE_MAP_X11(F2, 0x0044)

CODE_MAP_X11(F3, 0x0045)

CODE_MAP_X11(F4, 0x0046)

CODE_MAP_X11(F5, 0x0047)

CODE_MAP_X11(F6, 0x0048)

CODE_MAP_X11(F7, 0x0049)

CODE_MAP_X11(F8, 0x004A)

CODE_MAP_X11(F9, 0x004B)

CODE_MAP_X11(F10, 0x004C)

CODE_MAP_X11(F11, 0x005F)

CODE_MAP_X11(F12, 0x0060)

CODE_MAP_X11(F13, 0x00BF)

CODE_MAP_X11(F14, 0x00C0)

CODE_MAP_X11(F15, 0x00C1)

CODE_MAP_X11(F16, 0x00C2)

CODE_MAP_X11(F17, 0x00C3)

CODE_MAP_X11(F18, 0x00C4)

CODE_MAP_X11(F19, 0x00C5)

CODE_MAP_X11(F20, 0x00C6)

CODE_MAP_X11(F21, 0x00C7)

CODE_MAP_X11(F22, 0x00C8)

CODE_MAP_X11(F23, 0x00C9)

CODE_MAP_X11(F24, 0x00CA)

CODE_MAP_X11(PrintScreen, 0x006B)

CODE_MAP_X11(ScrollLock, 0x004E)

CODE_MAP_X11(Pause, 0x007F)

// Media keys
CODE_MAP_X11(BrowserBack, 0x00A6)

CODE_MAP_X11(BrowserFavorites, 0x00A4)

CODE_MAP_X11(BrowserForward, 0x00A7)

CODE_MAP_X11(BrowserHome, 0x00B4)

CODE_MAP_X11(BrowserRefresh, 0x00B5)

CODE_MAP_X11(BrowserSearch, 0x00E1)

CODE_MAP_X11(BrowserStop, 0x0088)

CODE_MAP_X11(Eject, 0x00A9)

CODE_MAP_X11(LaunchApp1, 0x0098)

CODE_MAP_X11(LaunchApp2, 0x0094)

CODE_MAP_X11(LaunchMail, 0x00A3)

CODE_MAP_X11(MediaPlayPause, 0x00AC)

CODE_MAP_X11(MediaSelect, 0x00B3)

CODE_MAP_X11(MediaStop, 0x00AE)

CODE_MAP_X11(MediaTrackNext, 0x00AB)

CODE_MAP_X11(MediaTrackPrevious, 0x00AD)

CODE_MAP_X11(VolumeDown, 0x007A)

CODE_MAP_X11(VolumeMute, 0x0079)

CODE_MAP_X11(VolumeUp, 0x007B)

CODE_MAP_X11(WakeUp, 0x0097)

// Legacy editing keys
CODE_MAP_X11(Again, 0x0089)  // Again key on Sun keyboard

CODE_MAP_X11(Copy, 0x008D)  // Copy key on Sun keyboard

CODE_MAP_X11(Cut, 0x0091)  // Cut key on Sun keyboard

CODE_MAP_X11(Find, 0x0090)  // Find key on Sun keyboard

CODE_MAP_X11(Open, 0x008E)  // Open key on Sun keyboard

CODE_MAP_X11(Paste, 0x008F)  // Paste key on Sun keyboard

CODE_MAP_X11(Props, 0x008A)  // Props key on Sun keyboard

CODE_MAP_X11(Select, 0x008C)  // Front key on Sun keyboard

CODE_MAP_X11(Undo, 0x008B)  // Undo key on Sun keyboard

#undef CODE_MAP_X11
