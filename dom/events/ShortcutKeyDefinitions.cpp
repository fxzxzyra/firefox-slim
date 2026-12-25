/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

#include "ShortcutKeys.h"

/**
 * Shortcut keys for input, textarea, page navigation and HTML editing.
 * Update test/gtest/TestShortcutKeyDefinitions.cpp when changing mappings.
 * Additional commands may be provided by GTK NativeKeyBindings.
 */

namespace mozilla {

ShortcutKeyData ShortcutKeys::sInputHandlers[] = {
    // clang-format off
    /**************************************************************************
     * Arrow keys to move caret in <input>.
     **************************************************************************/
    {u"keypress", u"VK_LEFT",  nullptr, nullptr,  u"cmd_moveLeft"},
    {u"keypress", u"VK_RIGHT", nullptr, nullptr,  u"cmd_moveRight"},
    {u"keypress", u"VK_UP",    nullptr, nullptr,  u"cmd_moveUp"},
    {u"keypress", u"VK_DOWN",  nullptr, nullptr,  u"cmd_moveDown"},

    /**************************************************************************
     * Arrow keys to select a char/line in <input>.
     **************************************************************************/
    {u"keypress", u"VK_LEFT",  nullptr, u"shift", u"cmd_selectLeft"},
    {u"keypress", u"VK_RIGHT", nullptr, u"shift", u"cmd_selectRight"},
    {u"keypress", u"VK_UP",    nullptr, u"shift", u"cmd_selectUp"},
    {u"keypress", u"VK_DOWN",  nullptr, u"shift", u"cmd_selectDown"},

    /**************************************************************************
     * Common editor commands in <input>.
     **************************************************************************/
    {u"keypress", nullptr, u"c", u"accel",       u"cmd_copy"},
    {u"keypress", nullptr, u"x", u"accel",       u"cmd_cut"},
    {u"keypress", nullptr, u"v", u"accel",       u"cmd_paste"},
    {u"keypress", nullptr, u"z", u"accel",       u"cmd_undo"},
    {u"keypress", nullptr, u"z", u"accel,shift", u"cmd_redo"},

    {u"keypress", nullptr, u"v", u"accel,shift",     u"cmd_pasteNoFormatting"},

    {u"keypress", nullptr, u"y", u"accel",       u"cmd_redo"},

    {u"keypress", nullptr, u"a", u"accel",       u"cmd_selectAll"},

    // clang-format on

    {nullptr, nullptr, nullptr, nullptr, nullptr}};

ShortcutKeyData ShortcutKeys::sTextAreaHandlers[] = {
    // clang-format off
    /**************************************************************************
     * Arrow keys to move caret in <textarea>.
     **************************************************************************/
    {u"keypress", u"VK_LEFT",  nullptr, nullptr, u"cmd_moveLeft"},
    {u"keypress", u"VK_RIGHT", nullptr, nullptr, u"cmd_moveRight"},
    {u"keypress", u"VK_UP",    nullptr, nullptr, u"cmd_moveUp"},
    {u"keypress", u"VK_DOWN",  nullptr, nullptr, u"cmd_moveDown"},

    /**************************************************************************
     * Arrow keys to select a char/line in <textarea>.
     **************************************************************************/
    {u"keypress", u"VK_LEFT",  nullptr, u"shift", u"cmd_selectLeft"},
    {u"keypress", u"VK_RIGHT", nullptr, u"shift", u"cmd_selectRight"},
    {u"keypress", u"VK_UP",    nullptr, u"shift", u"cmd_selectUp"},
    {u"keypress", u"VK_DOWN",  nullptr, u"shift", u"cmd_selectDown"},

    /**************************************************************************
     * Insert key in <textarea>.
     **************************************************************************/

    {u"keypress", nullptr, u"v", u"accel,shift",     u"cmd_pasteNoFormatting"},

    /**************************************************************************
     * Common editor commands in <textarea>.
     **************************************************************************/
    {u"keypress", nullptr, u"c", u"accel",       u"cmd_copy"},
    {u"keypress", nullptr, u"x", u"accel",       u"cmd_cut"},
    {u"keypress", nullptr, u"v", u"accel",       u"cmd_paste"},
    {u"keypress", nullptr, u"z", u"accel",       u"cmd_undo"},
    {u"keypress", nullptr, u"z", u"accel,shift", u"cmd_redo"},

    {u"keypress", nullptr, u"y", u"accel",       u"cmd_redo"},

    {u"keypress", nullptr, u"a", u"accel",       u"cmd_selectAll"},

    // clang-format on

    {nullptr, nullptr, nullptr, nullptr, nullptr}};

ShortcutKeyData ShortcutKeys::sBrowserHandlers[] = {
    // clang-format off
    /**************************************************************************
     * Arrow keys to move caret in non-editable element.
     **************************************************************************/
    {u"keypress", u"VK_LEFT",  nullptr, nullptr,  u"cmd_moveLeft"},
    {u"keypress", u"VK_RIGHT", nullptr, nullptr,  u"cmd_moveRight"},
    {u"keypress", u"VK_UP",    nullptr, nullptr,  u"cmd_moveUp"},
    {u"keypress", u"VK_DOWN",  nullptr, nullptr,  u"cmd_moveDown"},

    /**************************************************************************
     * Arrow keys to select a char/line in non-editable element.
     **************************************************************************/
    {u"keypress", u"VK_LEFT",  nullptr, u"shift", u"cmd_selectLeft"},
    {u"keypress", u"VK_RIGHT", nullptr, u"shift", u"cmd_selectRight"},
    {u"keypress", u"VK_UP",    nullptr, u"shift", u"cmd_selectUp"},
    {u"keypress", u"VK_DOWN",  nullptr, u"shift", u"cmd_selectDown"},

    /**************************************************************************
     * Arrow keys per word in non-editable element.
     **************************************************************************/
    {u"keypress", u"VK_LEFT",  nullptr, u"control",       u"cmd_moveLeft2"},
    {u"keypress", u"VK_RIGHT", nullptr, u"control",       u"cmd_moveRight2"},
    {u"keypress", u"VK_LEFT",  nullptr, u"control,shift", u"cmd_selectLeft2"},
    {u"keypress", u"VK_RIGHT", nullptr, u"control,shift", u"cmd_selectRight2"},

    /**************************************************************************
     * Arrow keys per block in non-editable element.
     **************************************************************************/
    {u"keypress", u"VK_UP",   nullptr, u"control",       u"cmd_moveUp2"},
    {u"keypress", u"VK_DOWN", nullptr, u"control",       u"cmd_moveDown2"},
    {u"keypress", u"VK_UP",   nullptr, u"control,shift", u"cmd_selectUp2"},
    {u"keypress", u"VK_DOWN", nullptr, u"control,shift", u"cmd_selectDown2"},

    /**************************************************************************
     * PageUp/PageDown keys in non-editable element.
     **************************************************************************/
    {u"keypress", u"VK_PAGE_UP",   nullptr, nullptr,      u"cmd_movePageUp"},
    {u"keypress", u"VK_PAGE_DOWN", nullptr, nullptr,      u"cmd_movePageDown"},
    {u"keypress", u"VK_PAGE_UP",   nullptr, u"shift",     u"cmd_selectPageUp"},
    {u"keypress", u"VK_PAGE_DOWN", nullptr, u"shift",     u"cmd_selectPageDown"},

    /**************************************************************************
     * Home/End keys in non-editable element.
     **************************************************************************/
    {u"keypress", u"VK_HOME", nullptr, nullptr,          u"cmd_beginLine"},
    {u"keypress", u"VK_END",  nullptr, nullptr,          u"cmd_endLine"},
    {u"keypress", u"VK_HOME", nullptr, u"shift",         u"cmd_selectBeginLine"},
    {u"keypress", u"VK_END",  nullptr, u"shift",         u"cmd_selectEndLine"},
    {u"keypress", u"VK_HOME", nullptr, u"control",       u"cmd_moveTop"},
    {u"keypress", u"VK_END",  nullptr, u"control",       u"cmd_moveBottom"},
    {u"keypress", u"VK_HOME", nullptr, u"shift,control", u"cmd_selectTop"},
    {u"keypress", u"VK_END",  nullptr, u"shift,control", u"cmd_selectBottom"},

    /**************************************************************************
     * Insert key in non-editable element.
     **************************************************************************/
    {u"keypress", u"VK_INSERT",    nullptr, u"control",        u"cmd_copy"},

    /**************************************************************************
     * Delete key in non-editable element.
     **************************************************************************/
    {u"keypress", u"VK_DELETE", nullptr, u"shift",   u"cmd_cut"},
    {u"keypress", u"VK_DELETE", nullptr, u"control", u"cmd_copy"},

    /**************************************************************************
     * Common editor commands in non-editable element.
     **************************************************************************/
    {u"keypress", nullptr, u"c", u"accel",       u"cmd_copy"},
    {u"keypress", nullptr, u"x", u"accel",       u"cmd_cut"},
    {u"keypress", nullptr, u"v", u"accel",       u"cmd_paste"},
    {u"keypress", nullptr, u"v", u"accel,shift", u"cmd_pasteNoFormatting"},
    {u"keypress", nullptr, u"z", u"accel",       u"cmd_undo"},
    {u"keypress", nullptr, u"z", u"accel,shift", u"cmd_redo"},

    {u"keypress", nullptr, u"a", u"accel",       u"cmd_selectAll"},

    /**************************************************************************
     * Space key in non-editable element.
     **************************************************************************/
    {u"keypress", nullptr, u" ", nullptr,  u"cmd_scrollPageDown"},
    {u"keypress", nullptr, u" ", u"shift", u"cmd_scrollPageUp"},

    {nullptr, nullptr, nullptr, nullptr, nullptr}};

ShortcutKeyData ShortcutKeys::sEditorHandlers[] = {
    // clang-format off
    /**************************************************************************
     * Arrow keys to move caret in HTMLEditor.
     **************************************************************************/
    {u"keypress", u"VK_LEFT",  nullptr, nullptr,  u"cmd_moveLeft"},
    {u"keypress", u"VK_RIGHT", nullptr, nullptr,  u"cmd_moveRight"},
    {u"keypress", u"VK_UP",    nullptr, nullptr,  u"cmd_moveUp"},
    {u"keypress", u"VK_DOWN",  nullptr, nullptr,  u"cmd_moveDown"},

    /**************************************************************************
     * Arrow keys to select a char/line in HTMLEditor.
     **************************************************************************/
    {u"keypress", u"VK_LEFT",  nullptr, u"shift", u"cmd_selectLeft"},
    {u"keypress", u"VK_RIGHT", nullptr, u"shift", u"cmd_selectRight"},
    {u"keypress", u"VK_UP",    nullptr, u"shift", u"cmd_selectUp"},
    {u"keypress", u"VK_DOWN",  nullptr, u"shift", u"cmd_selectDown"},

    /**************************************************************************
     * Common editor commands in HTMLEditor.
     **************************************************************************/
    {u"keypress", nullptr, u"c", u"accel",           u"cmd_copy"},
    {u"keypress", nullptr, u"x", u"accel",           u"cmd_cut"},
    {u"keypress", nullptr, u"v", u"accel",           u"cmd_paste"},
    {u"keypress", nullptr, u"v", u"accel,shift",     u"cmd_pasteNoFormatting"},
    {u"keypress", nullptr, u"z", u"accel",           u"cmd_undo"},
    {u"keypress", nullptr, u"z", u"accel,shift",     u"cmd_redo"},

    {u"keypress", nullptr, u"y", u"accel",           u"cmd_redo"},

    {u"keypress", nullptr, u"a", u"accel",           u"cmd_selectAll"},

    /**************************************************************************
     * Space key in HTMLEditor.
     **************************************************************************/
    {u"keypress", nullptr, u" ", nullptr,  u"cmd_scrollPageDown"},
    {u"keypress", nullptr, u" ", u"shift", u"cmd_scrollPageUp"},

    // clang-format on

    {nullptr, nullptr, nullptr, nullptr, nullptr}};

}  // namespace mozilla
