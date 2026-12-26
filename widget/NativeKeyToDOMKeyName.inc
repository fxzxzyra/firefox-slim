/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this file,
 * You can obtain one at http://mozilla.org/MPL/2.0/. */

/**
 * This header file defines simple key mapping between GDK keyval and
 * DOM key name index.
 * You must define NS_NATIVE_KEY_TO_DOM_KEY_NAME_INDEX macro before include
 * this.
 *
 * It must have two arguments, (aNativeKey, aKeyNameIndex).
 * aNativeKey is a GDK keyval.
 * aKeyNameIndex is the widget::KeyNameIndex value.
 */

#define KEY_MAP_GTK(aCPPKeyName, aNativeKey) \
  NS_NATIVE_KEY_TO_DOM_KEY_NAME_INDEX(aNativeKey, KEY_NAME_INDEX_##aCPPKeyName)

/******************************************************************************
 * Modifier Keys
 ******************************************************************************/
// Alt
KEY_MAP_GTK(Alt, GDK_Alt_L)
KEY_MAP_GTK(Alt, GDK_Alt_R)
KEY_MAP_GTK(Alt, GDK_Meta_L)
KEY_MAP_GTK(Alt, GDK_Meta_R)

// AltGraph
KEY_MAP_GTK     (AltGraph, GDK_Mode_switch /* same as GDK_kana_switch,
                                              GDK_ISO_Group_Shift and
                                              GDK_script_switch */)
// Let's treat both Level 3 shift and Level 5 shift as AltGr.
// And also, let's treat Latch key and Lock key as AltGr key too like
// GDK_Shift_Lock.
KEY_MAP_GTK(AltGraph, GDK_ISO_Level3_Shift)
KEY_MAP_GTK(AltGraph, GDK_ISO_Level3_Latch)
KEY_MAP_GTK(AltGraph, GDK_ISO_Level3_Lock)
KEY_MAP_GTK(AltGraph, GDK_ISO_Level5_Shift)
KEY_MAP_GTK(AltGraph, GDK_ISO_Level5_Latch)
KEY_MAP_GTK(AltGraph, GDK_ISO_Level5_Lock)

// CapsLock
KEY_MAP_GTK(CapsLock, GDK_Caps_Lock)

// Control
KEY_MAP_GTK(Control, GDK_Control_L)
KEY_MAP_GTK(Control, GDK_Control_R)

// Meta
KEY_MAP_GTK(Meta, GDK_Super_L)
KEY_MAP_GTK(Meta, GDK_Super_R)
KEY_MAP_GTK(Meta, GDK_Hyper_L)
KEY_MAP_GTK(Meta, GDK_Hyper_R)

// NumLock
KEY_MAP_GTK(NumLock, GDK_Num_Lock)

// ScrollLock
KEY_MAP_GTK(ScrollLock, GDK_Scroll_Lock)

// Shift
KEY_MAP_GTK(Shift, GDK_Shift_L)
KEY_MAP_GTK(Shift, GDK_Shift_R)
KEY_MAP_GTK(Shift, GDK_Shift_Lock)  // Let's treat as Shift key (bug 769159)

/******************************************************************************
 * Whitespace Keys
 ******************************************************************************/
// Enter
KEY_MAP_GTK(Enter, GDK_Return)
KEY_MAP_GTK(Enter, GDK_KP_Enter)
KEY_MAP_GTK(Enter, GDK_ISO_Enter)
KEY_MAP_GTK(Enter, GDK_3270_Enter)

// Tab
KEY_MAP_GTK(Tab, GDK_Tab)
KEY_MAP_GTK(Tab, GDK_ISO_Left_Tab)  // Shift+Tab
KEY_MAP_GTK(Tab, GDK_KP_Tab)

/******************************************************************************
 * Navigation Keys
 ******************************************************************************/
// ArrowDown
KEY_MAP_GTK(ArrowDown, GDK_Down)
KEY_MAP_GTK(ArrowDown, GDK_KP_Down)

// ArrowLeft
KEY_MAP_GTK(ArrowLeft, GDK_Left)
KEY_MAP_GTK(ArrowLeft, GDK_KP_Left)

// ArrowRight
KEY_MAP_GTK(ArrowRight, GDK_Right)
KEY_MAP_GTK(ArrowRight, GDK_KP_Right)

// ArrowUp
KEY_MAP_GTK(ArrowUp, GDK_Up)
KEY_MAP_GTK(ArrowUp, GDK_KP_Up)

// End
KEY_MAP_GTK(End, GDK_End)
KEY_MAP_GTK(End, GDK_KP_End)

// Home
KEY_MAP_GTK(Home, GDK_Home)
KEY_MAP_GTK(Home, GDK_KP_Home)

// PageDown
KEY_MAP_GTK(PageDown, GDK_Page_Down /* same as GDK_Next */)
KEY_MAP_GTK(PageDown, GDK_KP_Page_Down /* same as GDK_KP_Next */)

// PageUp
KEY_MAP_GTK(PageUp, GDK_Page_Up /* same as GDK_Prior */)
KEY_MAP_GTK(PageUp, GDK_KP_Page_Up /* same as GDK_KP_Prior */)

/******************************************************************************
 * Editing Keys
 ******************************************************************************/
// Backspace
KEY_MAP_GTK(Backspace, GDK_BackSpace)

// Clear
KEY_MAP_GTK(Clear, GDK_Clear)

// Copy
KEY_MAP_GTK(Copy, GDK_Copy)

// CrSel
KEY_MAP_GTK(CrSel, GDK_3270_CursorSelect)  // legacy IBM keyboard layout

// Cut
KEY_MAP_GTK(Cut, GDK_Cut)

// Delete
KEY_MAP_GTK(Delete, GDK_Delete)
KEY_MAP_GTK(Delete, GDK_KP_Delete)

// EraseEof
KEY_MAP_GTK(EraseEof, GDK_3270_EraseEOF)  // legacy IBM keyboard layout

// ExSel
KEY_MAP_GTK(ExSel, GDK_3270_ExSelect)  // legacy IBM keyboard layout

// Insert
KEY_MAP_GTK(Insert, GDK_Insert)
KEY_MAP_GTK(Insert, GDK_KP_Insert)

// Paste
KEY_MAP_GTK(Paste, GDK_Paste)

// Redo
KEY_MAP_GTK(Redo, GDK_Redo)

// Undo
KEY_MAP_GTK(Undo, GDK_Undo)

/******************************************************************************
 * UI Keys
 ******************************************************************************/
// Attn
KEY_MAP_GTK(Attn, GDK_3270_Attn)  // legacy IBM keyboard layout

// Cancel
KEY_MAP_GTK(Cancel, GDK_Cancel)

// ContextMenu
KEY_MAP_GTK(ContextMenu, GDK_Menu)

// Escape
KEY_MAP_GTK(Escape, GDK_Escape)

// Execute
KEY_MAP_GTK(Execute, GDK_Execute)

// Find
KEY_MAP_GTK(Find, GDK_Find)

// Help
KEY_MAP_GTK(Help, GDK_Help)

// Pause
KEY_MAP_GTK(Pause, GDK_Pause)
// Break is typically mapped to Alt+Pause or Ctrl+Pause on GTK.
KEY_MAP_GTK(Pause, GDK_Break)

// Play
KEY_MAP_GTK(Play, GDK_3270_Play)  // legacy IBM keyboard layout

// Select
KEY_MAP_GTK(Select, GDK_Select)

// ZoomIn
KEY_MAP_GTK(ZoomIn, GDK_ZoomIn)

// ZoomOut
KEY_MAP_GTK(ZoomOut, GDK_ZoomOut)

/******************************************************************************
 * Device Keys
 ******************************************************************************/
// BrightnessDown
KEY_MAP_GTK(BrightnessDown, GDK_MonBrightnessDown)

// BrightnessUp
KEY_MAP_GTK(BrightnessUp, GDK_MonBrightnessUp)

// Eject
KEY_MAP_GTK(Eject, GDK_Eject)

// LogOff
KEY_MAP_GTK(LogOff, GDK_LogOff)

// PowerOff
KEY_MAP_GTK(PowerOff, GDK_PowerDown)
KEY_MAP_GTK(PowerOff, GDK_PowerOff)

// PrintScreen
KEY_MAP_GTK(PrintScreen, GDK_3270_PrintScreen)
KEY_MAP_GTK(PrintScreen, GDK_Print)
KEY_MAP_GTK(PrintScreen, GDK_Sys_Req)

// Hibernate
KEY_MAP_GTK(Hibernate, GDK_Hibernate)

// Standby
KEY_MAP_GTK(Standby, GDK_Standby)
KEY_MAP_GTK(Standby, GDK_Suspend)
KEY_MAP_GTK(Standby, GDK_Sleep)

// WakeUp
KEY_MAP_GTK(WakeUp, GDK_WakeUp)

/******************************************************************************
 * IME and Composition Keys
 ******************************************************************************/
// AllCandidates
KEY_MAP_GTK(AllCandidates, GDK_MultipleCandidate)  // OADG 109, Zen Koho

// Alphanumeric
KEY_MAP_GTK(Alphanumeric, GDK_Eisu_Shift)
KEY_MAP_GTK(Alphanumeric, GDK_Eisu_toggle)

// CodeInput
KEY_MAP_GTK(CodeInput, GDK_Codeinput)  // OADG 109, Kanji Bangou

// Compose
KEY_MAP_GTK(Compose, GDK_Multi_key)  // "Multi Key" is "Compose key" on X

// Convert
KEY_MAP_GTK(Convert, GDK_Henkan)

// Dead
KEY_MAP_GTK(Dead, GDK_dead_grave)
KEY_MAP_GTK(Dead, GDK_dead_acute)
KEY_MAP_GTK(Dead, GDK_dead_circumflex)
KEY_MAP_GTK(Dead, GDK_dead_tilde)  // Same as GDK_dead_perispomeni
KEY_MAP_GTK(Dead, GDK_dead_macron)
KEY_MAP_GTK(Dead, GDK_dead_breve)
KEY_MAP_GTK(Dead, GDK_dead_abovedot)
KEY_MAP_GTK(Dead, GDK_dead_diaeresis)
KEY_MAP_GTK(Dead, GDK_dead_abovering)
KEY_MAP_GTK(Dead, GDK_dead_doubleacute)
KEY_MAP_GTK(Dead, GDK_dead_caron)
KEY_MAP_GTK(Dead, GDK_dead_cedilla)
KEY_MAP_GTK(Dead, GDK_dead_ogonek)
KEY_MAP_GTK(Dead, GDK_dead_iota)
KEY_MAP_GTK(Dead, GDK_dead_voiced_sound)
KEY_MAP_GTK(Dead, GDK_dead_semivoiced_sound)
KEY_MAP_GTK(Dead, GDK_dead_belowdot)
KEY_MAP_GTK(Dead, GDK_dead_hook)
KEY_MAP_GTK(Dead, GDK_dead_horn)
KEY_MAP_GTK(Dead, GDK_dead_stroke)
KEY_MAP_GTK(Dead, GDK_dead_abovecomma)          // Same as GDK_dead_psili
KEY_MAP_GTK(Dead, GDK_dead_abovereversedcomma)  // Same as GDK_dead_dasia
KEY_MAP_GTK(Dead, GDK_dead_doublegrave)
KEY_MAP_GTK(Dead, GDK_dead_belowring)
KEY_MAP_GTK(Dead, GDK_dead_belowmacron)
KEY_MAP_GTK(Dead, GDK_dead_belowcircumflex)
KEY_MAP_GTK(Dead, GDK_dead_belowtilde)
KEY_MAP_GTK(Dead, GDK_dead_belowbreve)
KEY_MAP_GTK(Dead, GDK_dead_belowdiaeresis)
KEY_MAP_GTK(Dead, GDK_dead_invertedbreve)
KEY_MAP_GTK(Dead, GDK_dead_belowcomma)
KEY_MAP_GTK(Dead, GDK_dead_currency)
KEY_MAP_GTK(Dead, GDK_dead_a)
KEY_MAP_GTK(Dead, GDK_dead_A)
KEY_MAP_GTK(Dead, GDK_dead_e)
KEY_MAP_GTK(Dead, GDK_dead_E)
KEY_MAP_GTK(Dead, GDK_dead_i)
KEY_MAP_GTK(Dead, GDK_dead_I)
KEY_MAP_GTK(Dead, GDK_dead_o)
KEY_MAP_GTK(Dead, GDK_dead_O)
KEY_MAP_GTK(Dead, GDK_dead_u)
KEY_MAP_GTK(Dead, GDK_dead_U)
KEY_MAP_GTK(Dead, GDK_dead_small_schwa)
KEY_MAP_GTK(Dead, GDK_dead_capital_schwa)
KEY_MAP_GTK(Dead, GDK_dead_greek)

// GroupFirst
KEY_MAP_GTK(GroupFirst, GDK_ISO_First_Group)

// GroupLast
KEY_MAP_GTK(GroupLast, GDK_ISO_Last_Group)

// GroupNext
KEY_MAP_GTK(GroupNext, GDK_ISO_Next_Group)

// GroupPrevious
KEY_MAP_GTK(GroupPrevious, GDK_ISO_Prev_Group)

// NonConvert
KEY_MAP_GTK(NonConvert, GDK_Muhenkan)

// PreviousCandidate
KEY_MAP_GTK(PreviousCandidate, GDK_PreviousCandidate)  // OADG 109, Mae Koho

// SingleCandidate
KEY_MAP_GTK(SingleCandidate, GDK_SingleCandidate)

/******************************************************************************
 * Keys specific to Japanese keyboards
 ******************************************************************************/
// Hankaku
KEY_MAP_GTK(Hankaku, GDK_Hankaku)

// Hiragana
KEY_MAP_GTK(Hiragana, GDK_Hiragana)

// HiraganaKatakana
KEY_MAP_GTK(HiraganaKatakana, GDK_Hiragana_Katakana)

// KanaMode
KEY_MAP_GTK(KanaMode, GDK_Kana_Lock)
KEY_MAP_GTK(KanaMode, GDK_Kana_Shift)

// KanjiMode
KEY_MAP_GTK(KanjiMode, GDK_Kanji)  // Typically, Alt + Hankaku/Zenkaku key

// Katakana
KEY_MAP_GTK(Katakana, GDK_Katakana)

// Romaji
KEY_MAP_GTK(Romaji, GDK_Romaji)

// Zenkaku
KEY_MAP_GTK(Zenkaku, GDK_Zenkaku)

// ZenkakuHankaku
KEY_MAP_GTK(ZenkakuHankaku, GDK_Zenkaku_Hankaku)

/******************************************************************************
 * General-Purpose Function Keys
 ******************************************************************************/
// F1
KEY_MAP_GTK(F1, GDK_F1)
KEY_MAP_GTK(F1, GDK_KP_F1)

// F2
KEY_MAP_GTK(F2, GDK_F2)
KEY_MAP_GTK(F2, GDK_KP_F2)

// F3
KEY_MAP_GTK(F3, GDK_F3)
KEY_MAP_GTK(F3, GDK_KP_F3)

// F4
KEY_MAP_GTK(F4, GDK_F4)
KEY_MAP_GTK(F4, GDK_KP_F4)

// F5
KEY_MAP_GTK(F5, GDK_F5)

// F6
KEY_MAP_GTK(F6, GDK_F6)

// F7
KEY_MAP_GTK(F7, GDK_F7)

// F8
KEY_MAP_GTK(F8, GDK_F8)

// F9
KEY_MAP_GTK(F9, GDK_F9)

// F10
KEY_MAP_GTK(F10, GDK_F10)

// F11
KEY_MAP_GTK(F11, GDK_F11 /* same as GDK_L1 */)

// F12
KEY_MAP_GTK(F12, GDK_F12 /* same as GDK_L2 */)

// F13
KEY_MAP_GTK(F13, GDK_F13 /* same as GDK_L3 */)

// F14
KEY_MAP_GTK(F14, GDK_F14 /* same as GDK_L4 */)

// F15
KEY_MAP_GTK(F15, GDK_F15 /* same as GDK_L5 */)

// F16
KEY_MAP_GTK(F16, GDK_F16 /* same as GDK_L6 */)

// F17
KEY_MAP_GTK(F17, GDK_F17 /* same as GDK_L7 */)

// F18
KEY_MAP_GTK(F18, GDK_F18 /* same as GDK_L8 */)

// F19
KEY_MAP_GTK(F19, GDK_F19 /* same as GDK_L9 */)

// F20
KEY_MAP_GTK(F20, GDK_F20 /* same as GDK_L10 */)

// F21
KEY_MAP_GTK(F21, GDK_F21 /* same as GDK_R1 */)

// F22
KEY_MAP_GTK(F22, GDK_F22 /* same as GDK_R2 */)

// F23
KEY_MAP_GTK(F23, GDK_F23 /* same as GDK_R3 */)

// F24
KEY_MAP_GTK(F24, GDK_F24 /* same as GDK_R4 */)

// F25
KEY_MAP_GTK(F25, GDK_F25 /* same as GDK_R5 */)

// F26
KEY_MAP_GTK(F26, GDK_F26 /* same as GDK_R6 */)

// F27
KEY_MAP_GTK(F27, GDK_F27 /* same as GDK_R7 */)

// F28
KEY_MAP_GTK(F28, GDK_F28 /* same as GDK_R8 */)

// F29
KEY_MAP_GTK(F29, GDK_F29 /* same as GDK_R9 */)

// F30
KEY_MAP_GTK(F30, GDK_F30 /* same as GDK_R10 */)

// F31
KEY_MAP_GTK(F31, GDK_F31 /* same as GDK_R11 */)

// F32
KEY_MAP_GTK(F32, GDK_F32 /* same as GDK_R12 */)

// F33
KEY_MAP_GTK(F33, GDK_F33 /* same as GDK_R13 */)

// F34
KEY_MAP_GTK(F34, GDK_F34 /* same as GDK_R14 */)

// F35
KEY_MAP_GTK(F35, GDK_F35 /* same as GDK_R15 */)

/******************************************************************************
 * Multimedia Keys
 ******************************************************************************/
// Close
// NOTE: This is not a key to close disk tray, this is a key to close document
//       or window.
KEY_MAP_GTK(Close, GDK_Close)

// MailForward
KEY_MAP_GTK(MailForward, GDK_MailForward)

// MailReply
KEY_MAP_GTK(MailReply, GDK_Reply)

// MailSend
KEY_MAP_GTK(MailSend, GDK_Send)

// MediaFastForward
KEY_MAP_GTK(MediaFastForward, GDK_AudioForward)

// MediaPause
KEY_MAP_GTK(MediaPause, GDK_AudioPause)

// MediaPlay
KEY_MAP_GTK(MediaPlay, GDK_AudioPlay)

// MediaRecord
KEY_MAP_GTK(MediaRecord, GDK_AudioRecord)

// MediaRewind
KEY_MAP_GTK(MediaRewind, GDK_AudioRewind)

// MediaStop
KEY_MAP_GTK(MediaStop, GDK_AudioStop)

// MediaTrackNext
KEY_MAP_GTK(MediaTrackNext, GDK_AudioNext)

// MediaTrackPrevious
KEY_MAP_GTK(MediaTrackPrevious, GDK_AudioPrev)

// New
KEY_MAP_GTK(New, GDK_New)

// Open
KEY_MAP_GTK(Open, GDK_Open)

// Save
KEY_MAP_GTK(Save, GDK_Save)

// SpellCheck
KEY_MAP_GTK(SpellCheck, GDK_Spell)

/******************************************************************************
 * Audio Keys
 *****************************************************************************/
// AudioVolumeDown
KEY_MAP_GTK(AudioVolumeDown, GDK_AudioLowerVolume)

// AudioVolumeUp
KEY_MAP_GTK(AudioVolumeUp, GDK_AudioRaiseVolume)

// AudioVolumeMute
KEY_MAP_GTK(AudioVolumeMute, GDK_AudioMute)

/******************************************************************************
 * Application Keys
 ******************************************************************************/
// LaunchCalculator
KEY_MAP_GTK(LaunchCalculator, GDK_Calculator)

// LaunchCalendar
KEY_MAP_GTK(LaunchCalendar, GDK_Calendar)

// LaunchMail
KEY_MAP_GTK(LaunchMail, GDK_Mail)

// LaunchMediaPlayer
// GDK_CD is defined as "Launch CD/DVD player" in XF86keysym.h.
// Therefore, let's map it to media player rather than music player.
KEY_MAP_GTK(LaunchMediaPlayer, GDK_CD)
KEY_MAP_GTK(LaunchMediaPlayer, GDK_Video)
KEY_MAP_GTK(LaunchMediaPlayer, GDK_AudioMedia)

// LaunchMusicPlayer
KEY_MAP_GTK(LaunchMusicPlayer, GDK_Music)

// LaunchMyComputer
KEY_MAP_GTK(LaunchMyComputer, GDK_MyComputer)
KEY_MAP_GTK(LaunchMyComputer, GDK_Explorer)

// LaunchScreenSaver
KEY_MAP_GTK(LaunchScreenSaver, GDK_ScreenSaver)

// LaunchSpreadsheet
KEY_MAP_GTK(LaunchSpreadsheet, GDK_Excel)

// LaunchWebBrowser
KEY_MAP_GTK(LaunchWebBrowser, GDK_WWW)

// LaunchWebCam
KEY_MAP_GTK(LaunchWebCam, GDK_WebCam)

// LaunchWordProcessor
KEY_MAP_GTK(LaunchWordProcessor, GDK_Word)

// LaunchApplication1
KEY_MAP_GTK(LaunchApplication1, GDK_Launch0)

// LaunchApplication2
KEY_MAP_GTK(LaunchApplication2, GDK_Launch1)

// LaunchApplication3
KEY_MAP_GTK(LaunchApplication3, GDK_Launch2)

// LaunchApplication4
KEY_MAP_GTK(LaunchApplication4, GDK_Launch3)

// LaunchApplication5
KEY_MAP_GTK(LaunchApplication5, GDK_Launch4)

// LaunchApplication6
KEY_MAP_GTK(LaunchApplication6, GDK_Launch5)

// LaunchApplication7
KEY_MAP_GTK(LaunchApplication7, GDK_Launch6)

// LaunchApplication8
KEY_MAP_GTK(LaunchApplication8, GDK_Launch7)

// LaunchApplication9
KEY_MAP_GTK(LaunchApplication9, GDK_Launch8)

// LaunchApplication10
KEY_MAP_GTK(LaunchApplication10, GDK_Launch9)

// LaunchApplication11
KEY_MAP_GTK(LaunchApplication11, GDK_LaunchA)

// LaunchApplication12
KEY_MAP_GTK(LaunchApplication12, GDK_LaunchB)

// LaunchApplication13
KEY_MAP_GTK(LaunchApplication13, GDK_LaunchC)

// LaunchApplication14
KEY_MAP_GTK(LaunchApplication14, GDK_LaunchD)

// LaunchApplication15
KEY_MAP_GTK(LaunchApplication15, GDK_LaunchE)

// LaunchApplication16
KEY_MAP_GTK(LaunchApplication16, GDK_LaunchF)

/******************************************************************************
 * Browser Keys
 ******************************************************************************/
// BrowserBack
KEY_MAP_GTK(BrowserBack, GDK_Back)

// BrowserForward
KEY_MAP_GTK(BrowserForward, GDK_Forward)

// BrowserHome
KEY_MAP_GTK(BrowserHome, GDK_HomePage)

// BrowserRefresh
KEY_MAP_GTK(BrowserRefresh, GDK_Refresh)
KEY_MAP_GTK(BrowserRefresh, GDK_Reload)

// BrowserSearch
KEY_MAP_GTK(BrowserSearch, GDK_Search)

// BrowserStop
KEY_MAP_GTK(BrowserStop, GDK_Stop)

/******************************************************************************
 * Media Controller Keys
 ******************************************************************************/
// ColorF0Red
KEY_MAP_GTK(ColorF0Red, GDK_Red)

// ColorF1Green
KEY_MAP_GTK(ColorF1Green, GDK_Green)

// ColorF2Yellow
KEY_MAP_GTK(ColorF2Yellow, GDK_Yellow)

// ColorF3Blue
KEY_MAP_GTK(ColorF3Blue, GDK_Blue)

// Dimmer
KEY_MAP_GTK(Dimmer, GDK_BrightnessAdjust)

// RandomToggle
KEY_MAP_GTK(RandomToggle, GDK_AudioRandomPlay)

// Subtitle
KEY_MAP_GTK(Subtitle, GDK_Subtitle)

// VideoModeNext
KEY_MAP_GTK(VideoModeNext, GDK_Next_VMode)

#undef KEY_MAP_GTK
