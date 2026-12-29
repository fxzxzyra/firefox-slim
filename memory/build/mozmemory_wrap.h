/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

#ifndef mozmemory_wrap_h
#define mozmemory_wrap_h

// libmozglue exports the allocator and string duplication functions under
// their libc names. Use the _impl aliases inside the allocator to distinguish
// these entry points from the underlying jemalloc implementation.

#if defined(MOZ_MEMORY_IMPL) && !defined(IMPL_MFBT)
#  ifdef MFBT_API  // mozilla/Types.h was already included
#    error mozmemory_wrap.h has to be included before mozilla/Types.h when MOZ_MEMORY_IMPL is set and IMPL_MFBT is not.
#  endif
#  define IMPL_MFBT
#endif

#include "mozilla/Types.h"

#ifndef MOZ_EXTERN_C
#  ifdef __cplusplus
#    define MOZ_EXTERN_C extern "C"
#  else
#    define MOZ_EXTERN_C
#  endif
#endif

#define MOZ_MEMORY_API MOZ_EXTERN_C MFBT_API
#define MOZ_JEMALLOC_API MOZ_EXTERN_C MFBT_API
#define MOZ_JEMALLOC_API_NODISCARD MOZ_EXTERN_C [[nodiscard]] MFBT_API

// Malloc implementation functions
#define malloc_impl malloc
#define posix_memalign_impl posix_memalign
#define aligned_alloc_impl aligned_alloc
#define calloc_impl calloc
#define realloc_impl realloc
#define free_impl free
#define memalign_impl memalign
#define valloc_impl valloc
#define malloc_usable_size_impl malloc_usable_size
#define malloc_good_size_impl malloc_good_size

// Duplication functions
#define strndup_impl strndup
#define strdup_impl strdup

#endif  // mozmemory_wrap_h
