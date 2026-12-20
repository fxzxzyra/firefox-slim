/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

#include "VRService.h"
#include "VRShMem.h"
#include "gtest/gtest.h"
#include "mozilla/Preferences.h"
#include "mozilla/ScopeExit.h"

using namespace mozilla;
using namespace mozilla::gfx;

TEST(VRState, BorrowedStateDoesNotOwnStorage)
{
  VRShMem owner;
  auto* storage = owner.GetExternalShmem();
  {
    VRShMem service(storage);
    VRBrowserState input{};
    input.detectRuntimesOnly = true;
    owner.PushBrowserState(input);
    VRBrowserState output{};
    service.PullBrowserState(output);
    EXPECT_TRUE(output.detectRuntimesOnly);
  }
  VRSystemState state{};
  state.enumerationCompleted = true;
  owner.PushSystemState(state);
  EXPECT_TRUE(storage->state.enumerationCompleted);
}

TEST(VRState, IncompleteBrowserSnapshotPreservesLastState)
{
  VRShMem owner;
  VRShMem service(owner.GetExternalShmem());
  VRBrowserState input{};
  input.detectRuntimesOnly = true;
  owner.PushBrowserState(input);
  VRBrowserState output{};
  service.PullBrowserState(output);
  ASSERT_TRUE(output.detectRuntimesOnly);

  auto* storage = owner.GetExternalShmem();
  storage->geckoGenerationA = storage->geckoGenerationA + 1;
  storage->geckoState.detectRuntimesOnly = false;
  service.PullBrowserState(output);
  EXPECT_TRUE(output.detectRuntimesOnly);
  storage->geckoGenerationB = storage->geckoGenerationA;
  service.PullBrowserState(output);
  EXPECT_FALSE(output.detectRuntimesOnly);
}

TEST(VRState, ResetPublishesNewBrowserState)
{
  VRShMem owner;
  VRShMem service(owner.GetExternalShmem());
  VRBrowserState input{};
  input.detectRuntimesOnly = true;
  owner.PushBrowserState(input);
  VRBrowserState output{};
  service.PullBrowserState(output);
  ASSERT_TRUE(output.detectRuntimesOnly);

  owner.ClearShMem();
  input.detectRuntimesOnly = false;
  owner.PushBrowserState(input);
  service.PullBrowserState(output);
  EXPECT_FALSE(output.detectRuntimesOnly);
}

TEST(VRState, IncompleteSystemSnapshotPreservesLastState)
{
  VRShMem owner;
  VRShMem service(owner.GetExternalShmem());
  VRSystemState input{};
  input.displayState.isConnected = true;
  input.sensorState.inputFrameID = 42;
  input.enumerationCompleted = true;
  service.PushSystemState(input);
  VRDisplayState display{};
  VRHMDSensorState sensor{};
  std::array<VRControllerState, kVRControllerMaxCount> controllers{};
  bool enumerated = false;
  owner.PullSystemState(display, sensor, &controllers, enumerated);
  ASSERT_TRUE(display.isConnected);
  ASSERT_EQ(sensor.inputFrameID, 42U);
  ASSERT_TRUE(enumerated);

  auto* storage = owner.GetExternalShmem();
  storage->generationA = storage->generationA + 1;
  storage->state.displayState.isConnected = false;
  storage->state.sensorState.inputFrameID = 43;
  owner.PullSystemState(display, sensor, &controllers, enumerated);
  EXPECT_TRUE(display.isConnected);
  EXPECT_EQ(sensor.inputFrameID, 42U);
  storage->generationB = storage->generationA;
  owner.PullSystemState(display, sensor, &controllers, enumerated);
  EXPECT_FALSE(display.isConnected);
  EXPECT_EQ(sensor.inputFrameID, 43U);
}

TEST(VRState, ServiceCanRestartWithBorrowedStorage)
{
  const bool hadUserValue = Preferences::HasUserValue("dom.vr.puppet.enabled");
  const bool previous = Preferences::GetBool("dom.vr.puppet.enabled");
  Preferences::SetBool("dom.vr.puppet.enabled", true);
  const auto restore = MakeScopeExit([&] {
    if (hadUserValue) {
      Preferences::SetBool("dom.vr.puppet.enabled", previous);
    } else {
      Preferences::ClearUser("dom.vr.puppet.enabled");
    }
  });

  VRShMem owner;
  auto* storage = owner.GetExternalShmem();
  RefPtr<VRService> service = VRService::Create(storage);
  for (int restart = 0; restart < 2; ++restart) {
    owner.ClearShMem();
    VRBrowserState input{};
    owner.PushBrowserState(input);
    service->Start();
    service->Stop();
    EXPECT_EQ(owner.GetExternalShmem(), storage);
    EXPECT_GT(storage->generationA, 0);
  }
  service = nullptr;
  VRBrowserState input{};
  input.detectRuntimesOnly = true;
  owner.PushBrowserState(input);
  EXPECT_TRUE(storage->geckoState.detectRuntimesOnly);
}
