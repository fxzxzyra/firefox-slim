/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

// Each entry declares StyleLocked<name> and its RefPtrTraits in Gecko.
// Keep the corresponding Servo_<name>_AddRef and Servo_<name>_Release
// functions in servo/components/style/gecko/arc_types.rs in sync.

SERVO_LOCKED_ARC_TYPE(CssRules)
SERVO_LOCKED_ARC_TYPE(DeclarationBlock)
SERVO_LOCKED_ARC_TYPE(StyleRule)
SERVO_LOCKED_ARC_TYPE(ImportRule)
SERVO_LOCKED_ARC_TYPE(Keyframe)
SERVO_LOCKED_ARC_TYPE(KeyframesRule)
SERVO_LOCKED_ARC_TYPE(MediaList)
SERVO_LOCKED_ARC_TYPE(PageRule)
SERVO_LOCKED_ARC_TYPE(FontFaceRule)
SERVO_LOCKED_ARC_TYPE(CounterStyleRule)
SERVO_LOCKED_ARC_TYPE(PositionTryRule)
SERVO_LOCKED_ARC_TYPE(NestedDeclarationsRule)
