/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

// Each entry pairs Servo_<name>_Drop with its Style<type> pointer in Gecko.
// Define the matching function in servo/ports/geckolib/glue.rs. The list
// supplies forward declarations and std::default_delete specializations.

SERVO_BOXED_TYPE(StyleSet, PerDocumentStyleData)
SERVO_BOXED_TYPE(AnimationValueMap, AnimationValueMap)
SERVO_BOXED_TYPE(AuthorStyles, AuthorStyles)
SERVO_BOXED_TYPE(SelectorList, SelectorList)
SERVO_BOXED_TYPE(SharedMemoryBuilder, SharedMemoryBuilder)
SERVO_BOXED_TYPE(SourceSizeList, SourceSizeList)
SERVO_BOXED_TYPE(UseCounters, UseCounters)
SERVO_BOXED_TYPE(NumericDeclaration, NumericDeclaration)
SERVO_BOXED_TYPE(SumValue, SumValue)
