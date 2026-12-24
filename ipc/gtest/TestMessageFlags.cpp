/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this file,
 * You can obtain one at http://mozilla.org/MPL/2.0/. */

#include <bit>
#include <cstdint>
#include <initializer_list>

#include "chrome/common/ipc_message.h"
#include "gtest/gtest.h"

TEST(IPCMessage, SupportedHeaderFlags)
{
  using Message = IPC::Message;
  EXPECT_TRUE(Message::HeaderFlags().IsValid());

  for (auto level : {Message::NOT_NESTED, Message::NESTED_INSIDE_SYNC,
                     Message::NESTED_INSIDE_CPOW}) {
    for (auto priority : {Message::NORMAL_PRIORITY, Message::INPUT_PRIORITY,
                          Message::VSYNC_PRIORITY, Message::MEDIUMHIGH_PRIORITY,
                          Message::CONTROL_PRIORITY, Message::LOW_PRIORITY}) {
      for (auto compression :
           {Message::COMPRESSION_NONE, Message::COMPRESSION_ENABLED,
            Message::COMPRESSION_ALL}) {
        Message::HeaderFlags flags(level, priority, compression,
                                   Message::LAZY_SEND, Message::CONSTRUCTOR,
                                   Message::SYNC, Message::REPLY);
        EXPECT_TRUE(flags.IsValid());
      }
    }
  }
}

TEST(IPCMessage, UnsupportedHeaderFlags)
{
  for (uint32_t bit = 0x1000; bit; bit <<= 1) {
    auto flags = std::bit_cast<IPC::Message::HeaderFlags>(
        bit | uint32_t(IPC::Message::NOT_NESTED));
    EXPECT_FALSE(flags.IsValid());
  }
}
