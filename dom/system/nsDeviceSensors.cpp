/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

#include "nsDeviceSensors.h"

#include <cmath>

#include "mozilla/ErrorResult.h"
#include "mozilla/RefPtr.h"
#include "mozilla/StaticPrefs_device.h"
#include "mozilla/dom/BrowsingContext.h"
#include "mozilla/dom/DeviceLightEvent.h"
#include "mozilla/dom/DeviceOrientationEvent.h"
#include "mozilla/dom/DeviceOrientationEventBinding.h"
#include "mozilla/dom/Document.h"
#include "mozilla/dom/Event.h"
#include "mozilla/dom/UserProximityEvent.h"
#include "nsCOMArray.h"
#include "nsCOMPtr.h"
#include "nsContentUtils.h"
#include "nsDebug.h"
#include "nsGlobalWindowInner.h"
#include "nsIPrincipal.h"
#include "nsIScriptObjectPrincipal.h"
#include "nsPIDOMWindow.h"
#include "nsPIDOMWindowInlines.h"
#include "nsThreadUtils.h"

using namespace mozilla;
using namespace mozilla::dom;

#define DEFAULT_SENSOR_POLL 100

NS_IMPL_ISUPPORTS(nsDeviceSensors, nsIDeviceSensors)

NS_IMETHODIMP nsDeviceSensors::HasWindowListener(uint32_t aType,
                                                 nsIDOMWindow* aWindow,
                                                 bool* aRetVal) {
  *aRetVal = aType < mWindowListeners.size() &&
             IsSensorAllowedByPref(aType, aWindow) &&
             mWindowListeners[aType].Contains(aWindow);
  return NS_OK;
}

NS_IMETHODIMP nsDeviceSensors::AddWindowListener(uint32_t aType,
                                                 nsIDOMWindow* aWindow) {
  if (aType >= mWindowListeners.size()) {
    return NS_ERROR_INVALID_ARG;
  }
  auto& listeners = mWindowListeners[aType];
  if (!IsSensorAllowedByPref(aType, aWindow) || listeners.Contains(aWindow)) {
    return NS_OK;
  }
  listeners.AppendElement(aWindow);
  if (StaticPrefs::device_sensors_test_events()) {
    NS_DispatchToCurrentThread(NS_NewRunnableFunction(
        "DeviceSensorTestEvent", [self = RefPtr{this}, aType] {
          self->NotifySensorEvent(aType, 0.5f, 0.5f, 0.5f);
        }));
  }
  return NS_OK;
}

NS_IMETHODIMP nsDeviceSensors::RemoveWindowListener(uint32_t aType,
                                                    nsIDOMWindow* aWindow) {
  if (aType >= mWindowListeners.size()) {
    return NS_ERROR_INVALID_ARG;
  }
  mWindowListeners[aType].RemoveElement(aWindow);
  return NS_OK;
}

NS_IMETHODIMP nsDeviceSensors::RemoveWindowAsListener(nsIDOMWindow* aWindow) {
  for (auto& listeners : mWindowListeners) {
    listeners.RemoveElement(aWindow);
  }
  return NS_OK;
}

static bool WindowCannotReceiveSensorEvent(nsPIDOMWindowInner* aWindow) {
  // Check to see if this window is in the background.
  if (!aWindow || !aWindow->IsCurrentInnerWindow()) {
    return true;
  }

  nsPIDOMWindowOuter* windowOuter = aWindow->GetOuterWindow();
  BrowsingContext* topBC = aWindow->GetBrowsingContext()->Top();
  if (windowOuter->IsBackground() || !topBC->GetIsActiveBrowserWindow()) {
    nsGlobalWindowInner* win = nsGlobalWindowInner::Cast(aWindow);
    nsIPrincipal* principal = win->GetPrincipal();
    if (principal &&
        principal->Equals(
            nsContentUtils::GetFingerprintingProtectionPrincipal())) {
      return false;
    }
    return true;
  }

  // Check to see if this window is a cross-origin iframe:
  if (!topBC->IsInProcess()) {
    return true;
  }

  nsCOMPtr<nsIScriptObjectPrincipal> sop = do_QueryInterface(aWindow);
  nsCOMPtr<nsIScriptObjectPrincipal> topSop =
      do_QueryInterface(topBC->GetDOMWindow());
  if (!sop || !topSop) {
    return true;
  }

  nsIPrincipal* principal = sop->GetPrincipal();
  nsIPrincipal* topPrincipal = topSop->GetPrincipal();
  if (!principal || !topPrincipal) {
    return true;
  }

  return !principal->Subsumes(topPrincipal);
}

NS_IMETHODIMP nsDeviceSensors::NotifySensorEvent(uint32_t aType, float aX,
                                                 float aY, float aZ) {
  if (aType >= mWindowListeners.size()) {
    return NS_ERROR_INVALID_ARG;
  }
  const PRTime timestamp = PR_Now();
  // Dispatch can remove listeners or destroy their windows.
  nsCOMArray<nsIDOMWindow> windowListeners;
  for (auto* window : mWindowListeners[aType]) {
    windowListeners.AppendObject(window);
  }

  for (uint32_t i = windowListeners.Count(); i > 0;) {
    --i;

    nsCOMPtr<nsPIDOMWindowInner> pwindow =
        do_QueryInterface(windowListeners[i]);
    if (WindowCannotReceiveSensorEvent(pwindow)) {
      continue;
    }

    if (nsCOMPtr<Document> doc = pwindow->GetDoc()) {
      nsCOMPtr<mozilla::dom::EventTarget> target =
          do_QueryInterface(windowListeners[i]);
      switch (aType) {
        case TYPE_ACCELERATION:
        case TYPE_LINEAR_ACCELERATION:
        case TYPE_GYROSCOPE:
          FireDOMMotionEvent(doc, target, aType, timestamp, aX, aY, aZ);
          break;
        case TYPE_ORIENTATION:
          MaybeFireDOMOrientationEvent(target, aX, aY, aZ);
          break;
        case TYPE_PROXIMITY:
          MaybeFireDOMUserProximityEvent(target, aX, aZ);
          break;
        case TYPE_LIGHT:
          FireDOMLightEvent(target, aX);
          break;
      }
    }
  }
  return NS_OK;
}

void nsDeviceSensors::FireDOMLightEvent(mozilla::dom::EventTarget* aTarget,
                                        double aValue) {
  DeviceLightEventInit init;
  init.mBubbles = true;
  init.mCancelable = false;
  init.mValue = round(aValue);
  RefPtr<DeviceLightEvent> event =
      DeviceLightEvent::Constructor(aTarget, u"devicelight"_ns, init);

  event->SetTrusted(true);

  aTarget->DispatchEvent(*event);
}

void nsDeviceSensors::MaybeFireDOMUserProximityEvent(
    mozilla::dom::EventTarget* aTarget, double aValue, double aMax) {
  bool near = (aValue < aMax);
  if (mIsUserProximityNear != near) {
    mIsUserProximityNear = near;
    FireDOMUserProximityEvent(aTarget, mIsUserProximityNear);
  }
}

void nsDeviceSensors::FireDOMUserProximityEvent(
    mozilla::dom::EventTarget* aTarget, bool aNear) {
  UserProximityEventInit init;
  init.mBubbles = true;
  init.mCancelable = false;
  init.mNear = aNear;
  RefPtr<UserProximityEvent> event =
      UserProximityEvent::Constructor(aTarget, u"userproximity"_ns, init);

  event->SetTrusted(true);

  aTarget->DispatchEvent(*event);
}

void nsDeviceSensors::MaybeFireDOMOrientationEvent(EventTarget* aTarget,
                                                   double aAlpha, double aBeta,
                                                   double aGamma) {
  constexpr double kThreshold = 0.1;
  if (mLastOrientation &&
      !(std::abs(mLastOrientation->mAlpha - aAlpha) >= kThreshold &&
        std::abs(mLastOrientation->mBeta - aBeta) >= kThreshold &&
        std::abs(mLastOrientation->mGamma - aGamma) >= kThreshold)) {
    return;
  }

  DeviceOrientationEventInit init;
  init.mBubbles = true;
  init.mAbsolute = true;
  init.mAlpha.SetValue(aAlpha);
  init.mBeta.SetValue(aBeta);
  init.mGamma.SetValue(aGamma);

  // Absolute readings also feed the legacy deviceorientation event.
  auto dispatch = [&](const nsAString& aType) {
    RefPtr<DeviceOrientationEvent> event =
        DeviceOrientationEvent::Constructor(aTarget, aType, init);
    event->SetTrusted(true);
    aTarget->DispatchEvent(*event);
  };
  dispatch(u"deviceorientationabsolute"_ns);
  dispatch(u"deviceorientation"_ns);
  mLastOrientation = Some(Orientation{aAlpha, aBeta, aGamma});
}

void nsDeviceSensors::FireDOMMotionEvent(Document* doc, EventTarget* target,
                                         uint32_t type, PRTime timestamp,
                                         double x, double y, double z) {
  // Attempt to coalesce events
  TimeDuration sensorPollDuration =
      TimeDuration::FromMilliseconds(DEFAULT_SENSOR_POLL);
  bool fireEvent =
      (TimeStamp::Now() > mLastDOMMotionEventTime + sensorPollDuration) ||
      StaticPrefs::device_sensors_test_events();

  switch (type) {
    case TYPE_LINEAR_ACCELERATION:
      if (!mLastAcceleration) {
        mLastAcceleration.emplace();
      }
      mLastAcceleration->mX.SetValue(x);
      mLastAcceleration->mY.SetValue(y);
      mLastAcceleration->mZ.SetValue(z);
      break;
    case TYPE_ACCELERATION:
      if (!mLastAccelerationIncludingGravity) {
        mLastAccelerationIncludingGravity.emplace();
      }
      mLastAccelerationIncludingGravity->mX.SetValue(x);
      mLastAccelerationIncludingGravity->mY.SetValue(y);
      mLastAccelerationIncludingGravity->mZ.SetValue(z);
      break;
    case TYPE_GYROSCOPE:
      if (!mLastRotationRate) {
        mLastRotationRate.emplace();
      }
      mLastRotationRate->mAlpha.SetValue(x);
      mLastRotationRate->mBeta.SetValue(y);
      mLastRotationRate->mGamma.SetValue(z);
      break;
  }

  if (fireEvent) {
    if (!mLastAcceleration) {
      mLastAcceleration.emplace();
    }
    if (!mLastAccelerationIncludingGravity) {
      mLastAccelerationIncludingGravity.emplace();
    }
    if (!mLastRotationRate) {
      mLastRotationRate.emplace();
    }
  } else if (!mLastAcceleration || !mLastAccelerationIncludingGravity ||
             !mLastRotationRate) {
    return;
  }

  IgnoredErrorResult ignored;
  RefPtr<Event> event =
      doc->CreateEvent(u"DeviceMotionEvent"_ns, CallerType::System, ignored);
  if (!event) {
    return;
  }

  DeviceMotionEvent* me = static_cast<DeviceMotionEvent*>(event.get());

  me->InitDeviceMotionEvent(
      u"devicemotion"_ns, true, false, *mLastAcceleration,
      *mLastAccelerationIncludingGravity, *mLastRotationRate,
      Nullable<double>(DEFAULT_SENSOR_POLL), Nullable<uint64_t>(timestamp));

  event->SetTrusted(true);

  target->DispatchEvent(*event);

  mLastRotationRate.reset();
  mLastAccelerationIncludingGravity.reset();
  mLastAcceleration.reset();
  mLastDOMMotionEventTime = TimeStamp::Now();
}

bool nsDeviceSensors::IsSensorAllowedByPref(uint32_t aType,
                                            nsIDOMWindow* aWindow) {
  // checks "device.sensors.enabled" master pref
  if (!StaticPrefs::device_sensors_enabled()) {
    return false;
  }

  nsCOMPtr<nsPIDOMWindowInner> window = do_QueryInterface(aWindow);
  nsCOMPtr<Document> doc;
  if (window) {
    doc = window->GetExtantDoc();
  }

  switch (aType) {
    case TYPE_LINEAR_ACCELERATION:
    case TYPE_ACCELERATION:
    case TYPE_GYROSCOPE:
      // checks "device.sensors.motion.enabled" pref
      if (!StaticPrefs::device_sensors_motion_enabled()) {
        return false;
      }
      if (doc) {
        doc->WarnOnceAndReportAbout(DeprecatedOperations::eMotionEvent);
      }
      break;
    case TYPE_ORIENTATION:
      // checks "device.sensors.orientation.enabled" pref
      if (!StaticPrefs::device_sensors_orientation_enabled()) {
        return false;
      }
      if (doc) {
        doc->WarnOnceAndReportAbout(DeprecatedOperations::eOrientationEvent);
      }
      break;
    case TYPE_PROXIMITY:
      // checks "device.sensors.proximity.enabled" pref
      if (!StaticPrefs::device_sensors_proximity_enabled()) {
        return false;
      }
      if (doc) {
        doc->WarnOnceAndReportAbout(DeprecatedOperations::eProximityEvent);
      }
      break;
    case TYPE_LIGHT:
      // checks "device.sensors.ambientLight.enabled" pref
      if (!StaticPrefs::device_sensors_ambientLight_enabled()) {
        return false;
      }
      if (doc) {
        doc->WarnOnceAndReportAbout(DeprecatedOperations::eAmbientLightEvent);
      }
      break;
    default:
      MOZ_ASSERT_UNREACHABLE("Device sensor type not recognised");
      return false;
  }

  if (!window) {
    return true;
  }
  return !nsGlobalWindowInner::Cast(window)->ShouldResistFingerprinting(
      RFPTarget::DeviceSensors);
}
