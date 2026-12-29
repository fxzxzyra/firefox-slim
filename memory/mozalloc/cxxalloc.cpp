/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

#include <cstdlib>

#include "mozilla/Attributes.h"
#include "mozilla/Types.h"

extern "C" MFBT_API void* moz_xmalloc(size_t size) MOZ_INFALLIBLE_ALLOCATOR;

namespace std {
struct nothrow_t;
}

#define MOZALLOC_EXPORT_NEW MFBT_API

#include "mozilla/cxxalloc.h"
