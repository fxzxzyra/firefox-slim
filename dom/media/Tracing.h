/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this file,
 * You can obtain one at http://mozilla.org/MPL/2.0/. */

#ifndef TRACING_H
#define TRACING_H

#include <cstdio>

#include "AsyncLogger.h"
#include "mozilla/Attributes.h"

#ifdef MOZ_REAL_TIME_TRACING
extern mozilla::AsyncLogger gAudioCallbackTraceLogger;

#  define TRACE(aName) AutoTracer trace(aName);
#  define TRACE_COMMENT(aName, ...) AutoTracer trace(aName, __VA_ARGS__);
#  define TRACE_AUDIO_CALLBACK_FRAME_COUNT(aLocation, aFrames, aSampleRate) \
    gAudioCallbackTraceLogger.LogDuration(aLocation, aFrames, aSampleRate)

class MOZ_RAII AutoTracer {
 public:
  explicit AutoTracer(const char* aLocation, const char* aComment = nullptr);

  template <typename... Args>
  AutoTracer(const char* aLocation, const char* aFormat, Args... aArgs)
      : mLocation(aLocation), mComment(mBuffer) {
    if (gAudioCallbackTraceLogger.Enabled() &&
        snprintf(mBuffer, sizeof(mBuffer), aFormat, aArgs...) >= 0) {
      Begin();
    }
  }

  ~AutoTracer();

 private:
  void Begin();

  const char* const mLocation;
  const char* const mComment;
  char mBuffer[256];
  bool mStarted = false;
};
#else
#  define TRACE(aName)
#  define TRACE_COMMENT(aName, ...)
#  define TRACE_AUDIO_CALLBACK_FRAME_COUNT(aLocation, aFrames, aSampleRate)
#endif

#endif /* TRACING_H */
