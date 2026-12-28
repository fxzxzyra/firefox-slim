/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this file,
 * You can obtain one at http://mozilla.org/MPL/2.0/. */

#include "Hal.h"

#include "HalInternal.h"
#include "mozilla/dom/battery/Constants.h"
#include "mozilla/hal_sandbox/PHalChild.h"
#include "mozilla/Observer.h"
#include "mozilla/StaticPtr.h"
#include "nsThreadUtils.h"
#include "nsXULAppAPI.h"
#include "sandbox/SandboxHal.h"

namespace mozilla::hal {

[[maybe_unused]] static bool sInitialized = false;

namespace {

template <class InfoType>
class ObserversManager {
 public:
  void AddObserver(Observer<InfoType>* aObserver) {
    const bool wasEmpty = !mObservers.Length();
    mObservers.AddObserver(aObserver);
    if (wasEmpty) {
      EnableNotifications();
    }
  }

  void RemoveObserver(Observer<InfoType>* aObserver) {
    bool removed = mObservers.RemoveObserver(aObserver);
    if (!removed) {
      return;
    }

    if (mObservers.Length() == 0) {
      DisableNotifications();
    }
  }

  void BroadcastInformation(const InfoType& aInfo) {
    mObservers.Broadcast(aInfo);
  }

 protected:
  bool HasObservers() { return mObservers.Length() != 0; }

  ~ObserversManager() { MOZ_ASSERT(mObservers.Length() == 0); }

  virtual void EnableNotifications() = 0;
  virtual void DisableNotifications() = 0;

 private:
  mozilla::ObserverList<InfoType> mObservers;
};

class BatteryObserversManager final
    : public ObserversManager<BatteryInformation> {
 public:
  BatteryInformation GetCurrentInformation() {
    if (XRE_IsContentProcess() && !mHasValidCache) {
      if (auto* child = hal_sandbox::GetHalChild()) {
        mHasValidCache =
            child->SendGetCurrentBatteryInformation(&mInfo) && HasObservers();
      }
    }
    return mInfo;
  }

  void Notify(const BatteryInformation& aInfo) {
    if (mHasValidCache && mInfo.level() == aInfo.level() &&
        mInfo.charging() == aInfo.charging() &&
        mInfo.remainingTime() == aInfo.remainingTime()) {
      return;
    }
    mInfo = aInfo;
    mHasValidCache = !XRE_IsContentProcess() || HasObservers();
    BroadcastInformation(mInfo);
  }

 private:
  BatteryInformation mInfo{dom::battery::kDefaultLevel,
                           dom::battery::kDefaultCharging,
                           dom::battery::kDefaultRemainingTime};
  bool mHasValidCache = false;

  void EnableNotifications() override {
    if (XRE_IsContentProcess()) {
      if (auto* child = hal_sandbox::GetHalChild()) {
        child->SendEnableBatteryNotifications();
      }
    }
  }

  void DisableNotifications() override {
    if (XRE_IsContentProcess()) {
      if (auto* child = hal_sandbox::GetHalChild()) {
        child->SendDisableBatteryNotifications();
      }
      mHasValidCache = false;
    }
  }
};

class WakeLockObserversManager final
    : public ObserversManager<WakeLockInformation> {
 protected:
  void EnableNotifications() override {
    if (!XRE_IsContentProcess()) {
      hal_impl::EnableWakeLockNotifications();
    } else if (auto* child = hal_sandbox::GetHalChild()) {
      child->SendEnableWakeLockNotifications();
    }
  }

  void DisableNotifications() override {
    if (!XRE_IsContentProcess()) {
      hal_impl::DisableWakeLockNotifications();
    } else if (auto* child = hal_sandbox::GetHalChild()) {
      child->SendDisableWakeLockNotifications();
    }
  }
};

StaticAutoPtr<BatteryObserversManager> sBatteryObservers;
StaticAutoPtr<WakeLockObserversManager> sWakeLockObservers;

template <typename Manager>
Manager& GetObservers(StaticAutoPtr<Manager>& aObservers) {
  MOZ_ASSERT(NS_IsMainThread());
  if (!aObservers) {
    MOZ_ASSERT(sInitialized);
    aObservers = new Manager();
  }
  return *aObservers;
}

}  // namespace

void RegisterBatteryObserver(BatteryObserver* aObserver) {
  GetObservers(sBatteryObservers).AddObserver(aObserver);
}

void UnregisterBatteryObserver(BatteryObserver* aObserver) {
  GetObservers(sBatteryObservers).RemoveObserver(aObserver);
}

void GetCurrentBatteryInformation(BatteryInformation* aInfo) {
  *aInfo = GetObservers(sBatteryObservers).GetCurrentInformation();
}

void NotifyBatteryChange(const BatteryInformation& aInfo) {
  GetObservers(sBatteryObservers).Notify(aInfo);
}

void RegisterWakeLockObserver(WakeLockObserver* aObserver) {
  GetObservers(sWakeLockObservers).AddObserver(aObserver);
}

void UnregisterWakeLockObserver(WakeLockObserver* aObserver) {
  GetObservers(sWakeLockObservers).RemoveObserver(aObserver);
}

void ModifyWakeLock(const nsAString& aTopic, WakeLockControl aLockAdjust,
                    WakeLockControl aHiddenAdjust) {
  MOZ_ASSERT(NS_IsMainThread());
  if (!XRE_IsContentProcess()) {
    hal_impl::ModifyWakeLockWithChildID(aTopic, aLockAdjust, aHiddenAdjust,
                                        CONTENT_PROCESS_ID_MAIN);
  } else if (auto* child = hal_sandbox::GetHalChild()) {
    child->SendModifyWakeLock(aTopic, aLockAdjust, aHiddenAdjust);
  }
}

void GetWakeLockInfo(const nsAString& aTopic,
                     WakeLockInformation* aWakeLockInfo) {
  MOZ_ASSERT(NS_IsMainThread());
  if (!XRE_IsContentProcess()) {
    hal_impl::GetWakeLockInfo(aTopic, aWakeLockInfo);
  } else if (auto* child = hal_sandbox::GetHalChild()) {
    child->SendGetWakeLockInfo(aTopic, aWakeLockInfo);
  }
}

void NotifyWakeLockChange(const WakeLockInformation& aInfo) {
  GetObservers(sWakeLockObservers).BroadcastInformation(aInfo);
}

// From HalTypes.h.
const char* ProcessPriorityToString(ProcessPriority aPriority) {
  switch (aPriority) {
    case PROCESS_PRIORITY_PARENT_PROCESS:
      return "PARENT_PROCESS";
    case PROCESS_PRIORITY_PREALLOC:
      return "PREALLOC";
    case PROCESS_PRIORITY_FOREGROUND_HIGH:
      return "FOREGROUND_HIGH";
    case PROCESS_PRIORITY_FOREGROUND:
      return "FOREGROUND";
    case PROCESS_PRIORITY_BACKGROUND_PERCEIVABLE:
      return "BACKGROUND_PERCEIVABLE";
    case PROCESS_PRIORITY_BACKGROUND:
      return "BACKGROUND";
    case PROCESS_PRIORITY_UNKNOWN:
      return "UNKNOWN";
    default:
      MOZ_ASSERT(false);
      return "???";
  }
}

void Init() {
  MOZ_ASSERT(!sInitialized);

  WakeLockInit();

  sInitialized = true;
#ifdef MOZ_ENABLE_DBUS
  // Some parent callers only read a snapshot. Keep it current independently
  // of content subscriptions and the lifetime of the GPU process.
  if (XRE_IsParentProcess()) {
    hal_impl::StartBatteryMonitoring();
  }
#endif
}

void Shutdown() {
  MOZ_ASSERT(sInitialized);

#ifdef MOZ_ENABLE_DBUS
  if (XRE_IsParentProcess()) {
    hal_impl::StopBatteryMonitoring();
  }
#endif
  sBatteryObservers = nullptr;
  sWakeLockObservers = nullptr;

  sInitialized = false;
}

}  // namespace mozilla::hal
