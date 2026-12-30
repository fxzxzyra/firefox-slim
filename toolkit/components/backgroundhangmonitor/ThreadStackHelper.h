/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

#ifndef mozilla_ThreadStackHelper_h
#define mozilla_ThreadStackHelper_h

#include "js/ProfilingStack.h"
#include "GeckoProfiler.h"
#include "HangDetails.h"
#include "mozilla/Span.h"
#include "nsThread.h"

#include <stddef.h>

namespace mozilla {

/**
 * Create the helper on the target thread. Another thread can then call
 * GetStack to collect profiling and native frames from that thread.
 */
class ThreadStackHelper : public ProfilerStackCollector {
 private:
  HangStack* mStackToFill;
  Array<char, nsThread::kRunnableNameBufSize>* mRunnableNameBuffer = nullptr;
  size_t mMaxStackSize;
  size_t mMaxBufferSize;
  size_t mDesiredStackSize;
  size_t mDesiredBufferSize;

  bool PrepareStackBuffer(HangStack& aStack);

 public:
  /**
   * Create a ThreadStackHelper instance targeting the current thread.
   */
  ThreadStackHelper();

  /**
   * Retrieve the current interleaved stack of the thread associated with this
   * ThreadStackHelper.
   *
   * @param aStack        HangStack instance to be filled.
   * @param aRunnableName The name of the current runnable on the target thread.
   */
  void GetStack(HangStack& aStack, nsACString& aRunnableName);

  /**
   * Retrieve the thread's profiler thread ID.
   */
  ProfilerThreadId GetThreadId() const { return mThreadId; }

 protected:
  /**
   * ProfilerStackCollector
   */
  virtual void SetIsMainThread() override;
  virtual void CollectNativeLeafAddr(void* aAddr) override;
  virtual void CollectJitReturnAddr(void* aAddr) override;
  virtual void CollectWasmOrSyncJITFrame(JS::ProfilingCategoryPair aCategory,
                                         const char* aLabel,
                                         uint32_t aSourceId) override;
  virtual void CollectProfilingStackFrame(
      const js::ProfilingStackFrame& aEntry) override;

 private:
  bool MaybeAppendDynamicStackFrame(mozilla::Span<const char> aBuf);
  void TryAppendFrame(mozilla::HangEntry aFrame);

  // The profiler's unique thread identifier for the target thread.
  ProfilerThreadId mThreadId;
};

}  // namespace mozilla

#endif  // mozilla_ThreadStackHelper_h
