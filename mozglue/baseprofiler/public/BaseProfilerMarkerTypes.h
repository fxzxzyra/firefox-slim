/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

#ifndef BaseProfilerMarkerTypes_h
#define BaseProfilerMarkerTypes_h

// This header contains common marker type definitions.
//
// It #include's "mozilla/BaseProfilerMarkers.h", see that file for how to
// define other marker types, and how to add markers to the profiler buffers.
//
// If you don't need to use these common types, #include
// "mozilla/BaseProfilerMarkers.h" instead.
//
// These types do not depend on XPCOM. Gecko aliases are declared in
// "ProfilerMarkerTypes.h".

#include "mozilla/BaseProfilerMarkers.h"

namespace mozilla::baseprofiler::markers {

struct MediaSampleMarker : public BaseMarkerType<MediaSampleMarker> {
  static constexpr const char* Name = "MediaSample";
  using MS = MarkerSchema;
  static constexpr MS::Location Locations[] = {
      MS::Location::MarkerChart,
      MS::Location::MarkerTable,
  };
  static constexpr MS::PayloadField PayloadFields[] = {
      {"sampleStartTimeUs", MS::InputType::Int64, "Sample start time",
       MS::Format::Microseconds},
      {"sampleEndTimeUs", MS::InputType::Int64, "Sample end time",
       MS::Format::Microseconds},
      {"queueLength", MS::InputType::Int64, "Queue length",
       MS::Format::Integer},
  };
};

struct VideoFallingBehindMarker
    : public BaseMarkerType<VideoFallingBehindMarker> {
  static constexpr const char* Name = "VideoFallingBehind";
  using MS = MarkerSchema;
  static constexpr MS::Location Locations[] = {
      MS::Location::MarkerChart,
      MS::Location::MarkerTable,
  };
  static constexpr MS::PayloadField PayloadFields[] = {
      {"videoFrameStartTimeUs", MS::InputType::Int64, "Video frame start time",
       MS::Format::Microseconds},
      {"mediaCurrentTimeUs", MS::InputType::Int64, "Media current time",
       MS::Format::Microseconds},
  };
};

struct ContentBuildMarker : public BaseMarkerType<ContentBuildMarker> {
  static constexpr const char* Name = "CONTENT_FULL_PAINT_TIME";
  using MS = MarkerSchema;
  static constexpr MS::Location Locations[] = {
      MS::Location::MarkerChart,
      MS::Location::MarkerTable,
  };
};

struct VideoSinkRenderMarker : public BaseMarkerType<VideoSinkRenderMarker> {
  static constexpr const char* Name = "VideoSinkRender";
  using MS = MarkerSchema;
  static constexpr MS::Location Locations[] = {
      MS::Location::MarkerChart,
      MS::Location::MarkerTable,
  };
  static constexpr MS::PayloadField PayloadFields[] = {
      {"clockTimeUs", MS::InputType::Int64, "Clock time",
       MS::Format::Microseconds},
  };
};

}  // namespace mozilla::baseprofiler::markers

#endif  // BaseProfilerMarkerTypes_h
