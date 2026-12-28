/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

// This header contains all definitions related to Base Profiler labels (outside
// of XUL).

#ifndef BaseProfilerLabels_h
#define BaseProfilerLabels_h

#include "BaseProfilingStack.h"

#include "mozilla/Attributes.h"
#include "mozilla/Maybe.h"
#include "mozilla/BaseProfilerRAIIMacro.h"
#include "mozilla/BaseProfilerState.h"
#include "mozilla/ThreadLocal.h"

#include <stdint.h>
#include <string>

namespace mozilla::baseprofiler {

// Insert an RAII object in this scope to enter a label stack frame. Any
// samples collected in this scope will contain this label in their stack.
// The label argument must be a static C string. It is usually of the
// form "ClassName::FunctionName". (Ideally we'd use the compiler to provide
// that for us, but __func__ gives us the function name without the class
// name.) If the label applies to only part of a function, you can qualify it
// like this: "ClassName::FunctionName:PartName".
//
// Use AUTO_BASE_PROFILER_LABEL_DYNAMIC_STRING for additional dynamic text.
#define AUTO_BASE_PROFILER_LABEL(label, categoryPair)       \
  ::mozilla::baseprofiler::AutoProfilerLabel PROFILER_RAII( \
      label, nullptr,                                       \
      ::mozilla::baseprofiler::ProfilingCategoryPair::categoryPair)

// Like AUTO_BASE_PROFILER_LABEL, with an additional std::string copied into
// this scope. The string and label are created only while the profiler is
// active. The string remains alive until after the label is popped.
#define AUTO_BASE_PROFILER_LABEL_DYNAMIC_STRING(label, categoryPair, str) \
  Maybe<std::string> autoStr;                                             \
  Maybe<::mozilla::baseprofiler::AutoProfilerLabel> raiiObjectString;     \
  if (::mozilla::baseprofiler::profiler_is_active()) {                    \
    autoStr.emplace(str);                                                 \
    raiiObjectString.emplace(                                             \
        label, autoStr->c_str(),                                          \
        ::mozilla::baseprofiler::ProfilingCategoryPair::categoryPair);    \
  }

// This class creates a non-owning ProfilingStack reference. Objects of this
// class are stack-allocated, and so exist within a thread, and are thus bounded
// by the lifetime of the thread, which ensures that the references held can't
// be used after the ProfilingStack is destroyed.
class MOZ_RAII AutoProfilerLabel {
 public:
  AutoProfilerLabel(const char* aLabel, const char* aDynamicString,
                    ProfilingCategoryPair aCategoryPair)
      : mProfilingStack(GetProfilingStack()) {
    if (mProfilingStack) {
      mProfilingStack->pushLabelFrame(aLabel, aDynamicString, aCategoryPair);
    }
  }

  ~AutoProfilerLabel() {
    // This function runs both on and off the main thread.

    if (mProfilingStack) {
      mProfilingStack->pop();
    }
  }

  MFBT_API static ProfilingStack* GetProfilingStack();

 private:
  // We save a ProfilingStack pointer in the ctor so we don't have to redo the
  // TLS lookup in the dtor.
  ProfilingStack* mProfilingStack;

 public:
  // See the comment on the definition in platform.cpp for details about this.
  static MOZ_THREAD_LOCAL(ProfilingStack*) sProfilingStack;
};

}  // namespace mozilla::baseprofiler

#endif  // BaseProfilerLabels_h
