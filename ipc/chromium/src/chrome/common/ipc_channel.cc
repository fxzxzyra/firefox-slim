// Copyright (c) 2006-2008 The Chromium Authors. All rights reserved.
// Use of this source code is governed by a BSD-style license that can be
// found in the LICENSE file.

#include "ipc_channel.h"

#include <errno.h>
#include <sys/socket.h>
#include "base/message_loop.h"
#include "mozilla/RefPtr.h"
#include "nsExceptionHandler.h"

#include "chrome/common/ipc_channel_posix.h"

namespace IPC {

Channel::Channel()
    : chan_cap_("ChannelImpl::SendMutex",
                MessageLoopForIO::current()->SerialEventTarget()) {}

Channel::~Channel() = default;

already_AddRefed<Channel> Channel::Create(ChannelHandle pipe,
                                          base::ProcessId other_pid) {
  return mozilla::MakeAndAddRef<ChannelPosix>(std::move(pipe), other_pid);
}

// static
bool Channel::CreateRawPipe(ChannelHandle* server, ChannelHandle* client) {
  int fds[2];
  if (socketpair(AF_UNIX, SOCK_STREAM | SOCK_CLOEXEC | SOCK_NONBLOCK, 0, fds) <
      0) {
    const int error = errno;
    CrashReporter::RecordAnnotationU32(
        CrashReporter::Annotation::IpcCreatePipeSocketPairErrno,
        static_cast<uint32_t>(error));
    errno = error;
    return false;
  }

  server->reset(fds[0]);
  client->reset(fds[1]);
  return true;
}

}  // namespace IPC
