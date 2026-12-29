/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

#include <charconv>
#include <cstdlib>
#include <string_view>

#include "mozilla/crash_helper_ffi_generated.h"

static int ParseDescriptor(std::string_view aArg) {
  int fd;
  const char* end = aArg.data() + aArg.size();
  auto [ptr, ec] = std::from_chars(aArg.data(), end, fd);
  return ec == std::errc{} && ptr == end && fd >= 0 ? fd : -1;
}

int main(int argc, char* argv[]) {
  if (argc != 5) {
    return EXIT_FAILURE;
  }

  int breakpadFd = ParseDescriptor(argv[1]);
  int ipcFd = ParseDescriptor(argv[2]);
  if (breakpadFd < 0 || ipcFd < 0 || breakpadFd == ipcFd) {
    return EXIT_FAILURE;
  }

  return crash_generator_logic(breakpadFd, ipcFd, argv[3], argv[4]);
}
