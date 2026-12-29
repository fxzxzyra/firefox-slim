/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this file,
 * You can obtain one at http://mozilla.org/MPL/2.0/. */

#include <cstdio>
#include <string>
#include <sys/signalfd.h>
#include <sys/ucontext.h>

#include "linux/crash_generation/client_info.h"
#include "linux/crash_generation/crash_generation_server.h"
#include "linux/handler/exception_handler.h"
#include "linux/handler/minidump_descriptor.h"

struct DirectAuxvDumpInfo;

#ifdef MOZ_PHC

#  include "PHC.h"

namespace mozilla::phc {

// HACK: The breakpad code expects this global variable even though we don't
// use it in the wrapper.
constinit mozilla::phc::AddrInfo gAddrInfo;

}  // namespace mozilla::phc

#endif  // defined(MOZ_PHC)

using google_breakpad::ClientInfo;
using google_breakpad::CrashGenerationServer;
using google_breakpad::ExceptionHandler;

// Keep these signatures in sync with
// crash_helper_server/src/breakpad_crash_generator.rs.
using RustDumpCallback = void (*)(const void*, pid_t, const ExtraCrashData*,
                                  const char*);
using RustAuxvCallback = bool (*)(const void*, pid_t, DirectAuxvDumpInfo*);

extern "C" void* CrashGenerationServer_init(int aSocket,
                                            const char* aMinidumpPath,
                                            const void* aGenerator,
                                            RustDumpCallback aDumpCallback,
                                            RustAuxvCallback aAuxvCallback) {
  std::string minidumpPath(aMinidumpPath);
  auto* server = new CrashGenerationServer(
      aSocket,
#ifdef MOZ_OXIDIZED_BREAKPAD
      [aGenerator, aAuxvCallback](pid_t aPid, DirectAuxvDumpInfo* aInfo) {
        return aAuxvCallback(aGenerator, aPid, aInfo);
      },
#endif
      [aGenerator, aDumpCallback](void*, const ClientInfo& aClient,
                                  const std::string& aPath) {
        aDumpCallback(aGenerator, aClient.pid(), aClient.extra_data(),
                      aPath.c_str());
      },
      nullptr, &minidumpPath);

  if (!server->Start()) {
    delete server;
    return nullptr;
  }

  return server;
}

extern "C" void CrashGenerationServer_shutdown(void* aServer) {
  delete static_cast<CrashGenerationServer*>(aServer);
}

extern "C" void CrashGenerationServer_set_path(void* aServer,
                                               const char* aMinidumpPath) {
  CrashGenerationServer* server = static_cast<CrashGenerationServer*>(aServer);
  server->SetPath(aMinidumpPath);
}

struct MinidumpCallbackResult {
  char* path;
  const size_t len;
};

using google_breakpad::MinidumpDescriptor;

static bool WriteMinidumpCallback(const MinidumpDescriptor& aDescriptor,
                                  void* aContext, const mozilla::phc::AddrInfo*,
                                  bool aSucceeded) {
  if (!aSucceeded) {
    return false;
  }

  auto* result = static_cast<MinidumpCallbackResult*>(aContext);
  int len = snprintf(result->path, result->len, "%s", aDescriptor.path());
  return len >= 0 && static_cast<size_t>(len) < result->len;
}

extern "C" bool WriteMinidumpForProcess(pid_t aProcess, pid_t aThread,
                                        const DirectAuxvDumpInfo* aAuxv,
                                        const char* aDumpPath,
                                        char* aResultPath,
                                        size_t aResultPathLen) {
  MinidumpCallbackResult result{aResultPath, aResultPathLen};
  return ExceptionHandler::WriteMinidumpForChild(
      aProcess, aThread,
#ifdef MOZ_OXIDIZED_BREAKPAD
      aAuxv,
#endif
      aDumpPath, WriteMinidumpCallback, &result);
}
