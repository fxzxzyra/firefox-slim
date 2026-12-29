/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

#include "util/NativeStack.h"

#include "mozilla/Assertions.h"  // MOZ_RELEASE_ASSERT

#include <pthread.h>
#ifdef __GLIBC__
#  include <dlfcn.h>
#  include <sys/syscall.h>
#  include <unistd.h>
#endif

#include "js/NativeStackLimits.h"  // JS_STACK_GROWTH_DIRECTION

void* js::GetNativeStackBaseImpl() {
#ifdef __GLIBC__
  // On the main thread glibc's pthread_getattr_np reads /proc/self/maps,
  // which may be unavailable in a sandbox. Use the initial stack pointer.
  if (syscall(SYS_gettid) == getpid()) {
    auto stackEnd =
        static_cast<void**>(dlsym(RTLD_DEFAULT, "__libc_stack_end"));
    MOZ_RELEASE_ASSERT(stackEnd && *stackEnd, "invalid glibc stack base");
    return *stackEnd;
  }
#endif

  pthread_attr_t attr;
  MOZ_RELEASE_ASSERT(pthread_getattr_np(pthread_self(), &attr) == 0,
                     "pthread_getattr_np failed");

  // pthread_attr_getstack returns the lowest address on all architectures.
  void* stackBase = nullptr;
  size_t stackSize = 0;
  int rc = pthread_attr_getstack(&attr, &stackBase, &stackSize);
  pthread_attr_destroy(&attr);
  MOZ_RELEASE_ASSERT(rc == 0 && stackBase, "invalid pthread stack bounds");

#if JS_STACK_GROWTH_DIRECTION > 0
  return stackBase;
#else
  return static_cast<char*>(stackBase) + stackSize;
#endif
}
