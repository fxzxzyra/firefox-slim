/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this file,
 * You can obtain one at http://mozilla.org/MPL/2.0/. */

#ifndef mozilla_Hal_h
#define mozilla_Hal_h

#include "mozilla/hal_sandbox/PHal.h"
#include "mozilla/HalBatteryInformation.h"
#include "mozilla/HalWakeLockInformation.h"
#include "mozilla/HalTypes.h"

namespace mozilla::hal {

/**
 * Initializes the HAL. This must be called before any other HAL function.
 */
void Init();

/**
 * Shuts down the HAL. Besides freeing all the used resources this will check
 * that all observers have been properly deregistered and assert if not.
 */
void Shutdown();

void RegisterBatteryObserver(BatteryObserver* aObserver);
void UnregisterBatteryObserver(BatteryObserver* aObserver);

/**
 * Returns the current battery information.
 */
void GetCurrentBatteryInformation(BatteryInformation* aBatteryInfo);

void RegisterWakeLockObserver(WakeLockObserver* aObserver);
void UnregisterWakeLockObserver(WakeLockObserver* aObserver);

/**
 * Adjust a wake lock's counts for the current process.
 *
 * @param aTopic        lock topic
 * @param aLockAdjust   to increase or decrease active locks
 * @param aHiddenAdjust to increase or decrease hidden locks
 */
void ModifyWakeLock(const nsAString& aTopic, WakeLockControl aLockAdjust,
                    WakeLockControl aHiddenAdjust);

/**
 * Query the wake lock numbers of aTopic.
 * @param aTopic        lock topic
 * @param aWakeLockInfo wake lock numbers
 */
void GetWakeLockInfo(const nsAString& aTopic,
                     WakeLockInformation* aWakeLockInfo);

// Adjust the Linux OOM score for a process. Called by the parent process.
void SetProcessPriority(int aPid, ProcessPriority aPriority);

}  // namespace mozilla::hal

#endif  // mozilla_Hal_h
