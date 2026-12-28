/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this file,
 * You can obtain one at http://mozilla.org/MPL/2.0/. */

#include "Tracing.h"

#ifdef MOZ_REAL_TIME_TRACING
using TracingPhase = mozilla::AsyncLogger::TracingPhase;

MOZ_RUNINIT mozilla::AsyncLogger gAudioCallbackTraceLogger;

AutoTracer::AutoTracer(const char* aLocation, const char* aComment)
    : mLocation(aLocation), mComment(aComment) {
  Begin();
}

void AutoTracer::Begin() {
  mStarted =
      gAudioCallbackTraceLogger.Log(mLocation, mComment, TracingPhase::BEGIN);
}

AutoTracer::~AutoTracer() {
  if (mStarted) {
    gAudioCallbackTraceLogger.Log(mLocation, mComment, TracingPhase::END);
  }
}
#endif
