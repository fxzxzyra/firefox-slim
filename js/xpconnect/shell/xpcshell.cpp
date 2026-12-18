/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

/* XPConnect JavaScript interactive shell. */

#include "mozilla/Bootstrap.h"

#include <stdio.h>

#include "XREShellData.h"

#include <gtk/gtk.h>

#include "mozilla/BaseProfiler.h"

#ifdef LIBFUZZER
#  include "FuzzerDefs.h"
#endif

int main(int argc, char** argv, char** envp) {
  // A default display may or may not be required for xpcshell tests, and so
  // is not created here. Instead we set the command line args, which is a
  // fairly cheap operation.
  gtk_parse_args(&argc, &argv);

  // unbuffer stdout so that output is in the correct order; note that stderr
  // is unbuffered by default
  setbuf(stdout, nullptr);

  char aLocal;
  mozilla::baseprofiler::profiler_init(&aLocal);

  XREShellData shellData;

  auto bootstrapResult = mozilla::GetBootstrap();
  if (bootstrapResult.isErr()) {
    return 2;
  }

  mozilla::Bootstrap::UniquePtr bootstrap = bootstrapResult.unwrap();

#ifdef LIBFUZZER
  shellData.fuzzerDriver = fuzzer::FuzzerDriver;
#endif
#ifdef AFLFUZZ
  shellData.fuzzerDriver = afl_interface_raw;
#endif

  int result = bootstrap->XRE_XPCShellMain(argc, argv, envp, &shellData);

  mozilla::baseprofiler::profiler_shutdown();

  return result;
}
