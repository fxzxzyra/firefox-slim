/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

#include "../../base/PollableEvent.h"
#include "../../base/nsSocketTransportService2.h"
#include "gtest/gtest.h"
#include "mozilla/Maybe.h"
#include "mozilla/gtest/MozAssertions.h"
#include "nsCOMPtr.h"
#include "nsISocketTransportService.h"
#include "nsServiceManagerUtils.h"
#include "nsThreadUtils.h"
#include "prio.h"

using namespace mozilla;
using namespace mozilla::net;

// Test for bug 1993248 - PR_CreatePipe doesn't set nonblocking flag
// This test verifies that PollableEvent::Clear() doesn't block when called
TEST(TestPollableEvent, ClearDoesNotBlock)
{
  nsCOMPtr<nsISocketTransportService> service =
      do_GetService("@mozilla.org/network/socket-transport-service;1");
  ASSERT_TRUE(service);

  auto* sts = gSocketTransportService;
  ASSERT_TRUE(sts);

  Maybe<PollableEvent> event;
  ASSERT_NS_SUCCEEDED(NS_DispatchAndSpinEventLoopUntilComplete(
      "TestPollableEvent::Create"_ns, sts,
      NS_NewRunnableFunction("TestPollableEvent::Create", [&]() {
        event.emplace();
        ASSERT_TRUE(event->Valid());
        PRPollDesc initial{event->PollableFD(), PR_POLL_READ, 0};
        ASSERT_EQ(1, PR_Poll(&initial, 1, PR_INTERVAL_NO_WAIT));
        ASSERT_TRUE(initial.out_flags & PR_POLL_READ);
        ASSERT_TRUE(event->Clear());
        ASSERT_TRUE(event->Signal());  // Socket thread signals are a no-op.
        ASSERT_EQ(0, PR_Poll(&initial, 1, PR_INTERVAL_NO_WAIT));
        ASSERT_TRUE(event->Clear());  // An empty pipe must not block.
      })));
  ASSERT_TRUE(event && event->Valid());

  // Signal from outside the socket thread, where Signal() writes to the pipe.
  PRPollDesc poll{event->PollableFD(), PR_POLL_READ, 0};
  ASSERT_EQ(0, PR_Poll(&poll, 1, PR_INTERVAL_NO_WAIT));
  ASSERT_TRUE(event->Signal());
  ASSERT_TRUE(event->Signal());
  ASSERT_EQ(1, PR_Poll(&poll, 1, PR_INTERVAL_NO_WAIT));
  ASSERT_TRUE(poll.out_flags & PR_POLL_READ);

  ASSERT_NS_SUCCEEDED(NS_DispatchAndSpinEventLoopUntilComplete(
      "TestPollableEvent::Clear"_ns, sts,
      NS_NewRunnableFunction("TestPollableEvent::Clear", [&]() {
        ASSERT_TRUE(event->Clear());
        ASSERT_TRUE(event->Clear());
      })));
  ASSERT_EQ(0, PR_Poll(&poll, 1, PR_INTERVAL_NO_WAIT));
}
