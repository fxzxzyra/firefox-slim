/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

#ifndef nsDeviceSensors_h
#define nsDeviceSensors_h

#include <array>

#include "mozilla/Maybe.h"
#include "mozilla/TimeStamp.h"
#include "mozilla/dom/DeviceMotionEvent.h"
#include "nsIDeviceSensors.h"
#include "nsTArray.h"
#include "prtime.h"

class nsIDOMWindow;

namespace mozilla::dom {
class Document;
class EventTarget;
}  // namespace mozilla::dom

class nsDeviceSensors final : public nsIDeviceSensors {
  using DeviceAccelerationInit = mozilla::dom::DeviceAccelerationInit;
  using DeviceRotationRateInit = mozilla::dom::DeviceRotationRateInit;
  struct Orientation {
    double mAlpha;
    double mBeta;
    double mGamma;
  };

 public:
  NS_DECL_ISUPPORTS
  NS_DECL_NSIDEVICESENSORS

 private:
  ~nsDeviceSensors() = default;

  // Windows unregister before destruction.
  std::array<nsTArray<nsIDOMWindow*>, TYPE_LIGHT + 1> mWindowListeners;

  void FireDOMLightEvent(mozilla::dom::EventTarget* aTarget, double value);

  void MaybeFireDOMUserProximityEvent(mozilla::dom::EventTarget* aTarget,
                                      double aValue, double aMax);

  void FireDOMUserProximityEvent(mozilla::dom::EventTarget* aTarget,
                                 bool aNear);

  void MaybeFireDOMOrientationEvent(mozilla::dom::EventTarget* aTarget,
                                    double aAlpha, double aBeta, double aGamma);

  void FireDOMMotionEvent(mozilla::dom::Document* domDoc,
                          mozilla::dom::EventTarget* target, uint32_t type,
                          PRTime timestamp, double x, double y, double z);

  bool IsSensorAllowedByPref(uint32_t aType, nsIDOMWindow* aWindow);

  mozilla::TimeStamp mLastDOMMotionEventTime = mozilla::TimeStamp::Now();
  bool mIsUserProximityNear = false;
  mozilla::Maybe<DeviceAccelerationInit> mLastAcceleration;
  mozilla::Maybe<DeviceAccelerationInit> mLastAccelerationIncludingGravity;
  mozilla::Maybe<DeviceRotationRateInit> mLastRotationRate;
  mozilla::Maybe<Orientation> mLastOrientation;
};

#endif
