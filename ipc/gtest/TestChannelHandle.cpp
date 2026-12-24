/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this file,
 * You can obtain one at http://mozilla.org/MPL/2.0/. */

#include <fcntl.h>
#include <initializer_list>
#include <unistd.h>
#include <utility>

#include "IPCTestUtils.h"
#include "chrome/common/ipc_channel.h"
#include "gtest/gtest.h"

TEST(IPCChannel, EmptyHandleSerialization)
{
  IPC::Channel::ChannelHandle input;
  IPC::Channel::ChannelHandle output;
  ASSERT_TRUE(mozilla::ipc::SerializeAndDeserialize(std::move(input), &output));
  EXPECT_FALSE(output);
}

TEST(IPCChannel, SocketPairOwnershipAndSerialization)
{
  IPC::Channel::ChannelHandle sender;
  IPC::Channel::ChannelHandle receiver;
  ASSERT_TRUE(IPC::Channel::CreateRawPipe(&sender, &receiver));
  ASSERT_TRUE(sender);
  ASSERT_TRUE(receiver);
  for (int fd : {sender.get(), receiver.get()}) {
    int statusFlags = fcntl(fd, F_GETFL);
    ASSERT_GE(statusFlags, 0);
    EXPECT_NE(statusFlags & O_NONBLOCK, 0);
    int descriptorFlags = fcntl(fd, F_GETFD);
    ASSERT_GE(descriptorFlags, 0);
    EXPECT_NE(descriptorFlags & FD_CLOEXEC, 0);
  }

  IPC::Channel::ChannelHandle transferred;
  ASSERT_TRUE(
      mozilla::ipc::SerializeAndDeserialize(std::move(sender), &transferred));
  EXPECT_FALSE(sender);
  ASSERT_TRUE(transferred);

  const char sent = 'I';
  ASSERT_EQ(write(transferred.get(), &sent, sizeof(sent)),
            ssize_t(sizeof(sent)));
  char received = 0;
  ASSERT_EQ(read(receiver.get(), &received, sizeof(received)),
            ssize_t(sizeof(received)));
  EXPECT_EQ(received, sent);
}
