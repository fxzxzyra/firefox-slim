/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

#ifndef mozilla_HalInternal_h
#define mozilla_HalInternal_h

#include "Hal.h"

namespace mozilla::hal {

void WakeLockInit();
void NotifyBatteryChange(const BatteryInformation& aInfo);
void NotifyWakeLockChange(const WakeLockInformation& aInfo);

}  // namespace mozilla::hal

namespace mozilla::hal_impl {

#ifdef MOZ_ENABLE_DBUS
void StartBatteryMonitoring();
void StopBatteryMonitoring();
#endif

void EnableWakeLockNotifications();
void DisableWakeLockNotifications();
void ModifyWakeLockWithChildID(const nsAString& aTopic,
                               hal::WakeLockControl aLockAdjust,
                               hal::WakeLockControl aHiddenAdjust,
                               uint64_t aChildID);
void GetWakeLockInfo(const nsAString& aTopic, hal::WakeLockInformation* aInfo);

}  // namespace mozilla::hal_impl

#endif  // mozilla_HalInternal_h
