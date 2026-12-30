/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

#ifndef mozilla_CrossProcessMutex_h
#define mozilla_CrossProcessMutex_h

#include <pthread.h>
#include "mozilla/Atomics.h"
#include "mozilla/Mutex.h"
#include "mozilla/ipc/SharedMemoryMapping.h"

namespace mozilla {

using CrossProcessMutexHandle = mozilla::ipc::MutableSharedMemoryHandle;

class CrossProcessMutex {
 public:
  explicit CrossProcessMutex(const char* aName);
  explicit CrossProcessMutex(CrossProcessMutexHandle aHandle);
  ~CrossProcessMutex();

  // The owning thread must unlock once for each recursive acquisition.
  void Lock();
  void Unlock();

  CrossProcessMutexHandle CloneHandle();

 private:
  CrossProcessMutex(const CrossProcessMutex&) = delete;
  CrossProcessMutex& operator=(const CrossProcessMutex&) = delete;

  mozilla::ipc::SharedMemoryMappingWithHandle mSharedBuffer;
  pthread_mutex_t* mMutex;
  mozilla::Atomic<int32_t>* mCount;
};

typedef detail::BaseAutoLock<CrossProcessMutex&> CrossProcessMutexAutoLock;
typedef detail::BaseAutoUnlock<CrossProcessMutex&> CrossProcessMutexAutoUnlock;

}  // namespace mozilla

#endif
