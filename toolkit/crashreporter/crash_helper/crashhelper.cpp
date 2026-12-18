/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

#include <cerrno>
#include <climits>
#include <cstdlib>

// For DirectAuxvDumpInfo
#include "mozilla/toolkit/crashreporter/rust_minidump_writer_linux_ffi_generated.h"
#include "mozilla/crash_helper_ffi_generated.h"

static int parse_int_or_exit(const BreakpadChar* aArg) {
  errno = 0;
  char* str_end = nullptr;
  long value = strtol(aArg, &str_end, 10);

  if ((errno != 0) || (value < 0) || (value > INT_MAX) ||
      (aArg == str_end) || (*str_end != '\0')) {
    exit(EXIT_FAILURE);
  }

  return static_cast<int>(value);
}

static BreakpadRawData parse_breakpad_data(const BreakpadChar* aArg) {
  return parse_int_or_exit(aArg);
}

int main(int argc, char* argv[]) {
  if (argc < 6) {
    return EXIT_FAILURE;
  }

  Pid client_pid = static_cast<Pid>(parse_int_or_exit(argv[1]));
  BreakpadRawData breakpad_data = parse_breakpad_data(argv[2]);
  return crash_generator_logic(client_pid, breakpad_data, argv[3], argv[5],
                               argv[4]);
}
