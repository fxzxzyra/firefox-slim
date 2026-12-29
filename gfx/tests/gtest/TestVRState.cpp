/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

#include "VRService.h"
#include "VRSharedState.h"
#include "gtest/gtest.h"
#include "mozilla/Preferences.h"
#include "mozilla/ScopeExit.h"

using namespace mozilla;
using namespace mozilla::gfx;

TEST(VRState, BrowserInputIsConsumedOnce)
{
  VRSharedState shared;
  VRBrowserState input{};
  input.detectRuntimesOnly = true;
  shared.PushBrowserState(input);
  VRBrowserState output{};
  shared.PullBrowserState(output);
  ASSERT_TRUE(output.detectRuntimesOnly);

  output.detectRuntimesOnly = false;
  shared.PullBrowserState(output);
  EXPECT_FALSE(output.detectRuntimesOnly);
}

TEST(VRState, ResetDiscardsPendingBrowserInput)
{
  VRSharedState shared;
  VRBrowserState input{};
  input.detectRuntimesOnly = true;
  shared.PushBrowserState(input);
  shared.Reset();
  VRBrowserState output{};
  shared.PullBrowserState(output);
  EXPECT_FALSE(output.detectRuntimesOnly);

  shared.PushBrowserState(input);
  shared.PullBrowserState(output);
  EXPECT_TRUE(output.detectRuntimesOnly);
}

TEST(VRState, SystemSnapshotRemainsAvailableUntilReset)
{
  VRSharedState shared;
  VRSystemState input{};
  input.displayState.isConnected = true;
  input.sensorState.inputFrameID = 42;
  input.controllerState[0].numHaptics = 2;
  input.enumerationCompleted = true;
  shared.PushSystemState(input);

  for (int read = 0; read < 2; ++read) {
    VRSystemState output{};
    shared.PullSystemState(output.displayState, output.sensorState,
                           output.controllerState, output.enumerationCompleted);
    EXPECT_TRUE(output.displayState.isConnected);
    EXPECT_EQ(output.sensorState.inputFrameID, 42U);
    EXPECT_EQ(output.controllerState[0].numHaptics, 2U);
    EXPECT_TRUE(output.enumerationCompleted);
  }

  input.displayState.shutdown = true;
  shared.PushSystemState(input);
  ASSERT_TRUE(shared.IsDisplayStateShutdown());
  shared.Reset();
  EXPECT_FALSE(shared.IsDisplayStateShutdown());
  VRSystemState output{};
  output.sensorState.inputFrameID = 7;
  shared.PullSystemState(output.displayState, output.sensorState,
                         output.controllerState, output.enumerationCompleted);
  EXPECT_EQ(output.sensorState.inputFrameID, 7U);
  EXPECT_FALSE(output.enumerationCompleted);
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

  VRSharedState shared;
  RefPtr<VRService> service = VRService::Create(shared);
  for (int restart = 0; restart < 2; ++restart) {
    shared.Reset();
    VRBrowserState input{};
    shared.PushBrowserState(input);
    service->Start();
    service->Stop();
    VRSystemState output{};
    output.sensorState.inputFrameID = UINT64_MAX;
    shared.PullSystemState(output.displayState, output.sensorState,
                           output.controllerState, output.enumerationCompleted);
    EXPECT_NE(output.sensorState.inputFrameID, UINT64_MAX);
  }
  service = nullptr;
  VRBrowserState input{};
  input.detectRuntimesOnly = true;
  shared.PushBrowserState(input);
  VRBrowserState output{};
  shared.PullBrowserState(output);
  EXPECT_TRUE(output.detectRuntimesOnly);
}
