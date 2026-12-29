/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

#ifndef js_public_NativeStackLimit_h
#define js_public_NativeStackLimit_h

#include "mozilla/Assertions.h"  // MOZ_ASSERT

#include <stddef.h>  // size_t
#include <stdint.h>  // uintptr_t, UINTPTR_MAX

#ifndef JS_STACK_GROWTH_DIRECTION
#  ifdef __hppa
#    define JS_STACK_GROWTH_DIRECTION (1)
#  else
#    define JS_STACK_GROWTH_DIRECTION (-1)
#  endif
#endif

namespace JS {

using NativeStackSize = size_t;

using NativeStackBase = uintptr_t;

using NativeStackLimit = uintptr_t;

#if JS_STACK_GROWTH_DIRECTION > 0
constexpr NativeStackLimit NativeStackLimitMin = 0;
constexpr NativeStackLimit NativeStackLimitMax = UINTPTR_MAX;
#else
constexpr NativeStackLimit NativeStackLimitMin = UINTPTR_MAX;
constexpr NativeStackLimit NativeStackLimitMax = 0;
#endif

inline NativeStackLimit GetNativeStackLimit(NativeStackBase base,
                                            NativeStackSize size) {
#if JS_STACK_GROWTH_DIRECTION > 0
  MOZ_ASSERT(base <= size_t(-1) - size);
  return base + size - 1;
#else
  MOZ_ASSERT(base >= size);
  return base - (size - 1);
#endif
}

}  // namespace JS

#endif /* js_public_NativeStackLimit_h */
