/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this file,
 * You can obtain one at http://mozilla.org/MPL/2.0/. */

#include <string>

#include "mozilla/ProcessType.h"

#  include <sys/signalfd.h>
#  include <sys/ucontext.h>
#  include "linux/crash_generation/client_info.h"
#  include "linux/crash_generation/crash_generation_server.h"
#  include "linux/handler/exception_handler.h"
#  include "linux/handler/minidump_descriptor.h"
#  include "mozilla/toolkit/crashreporter/rust_minidump_writer_linux_ffi_generated.h"
using breakpad_char = char;
using breakpad_string = std::string;
using breakpad_init_type = int;
using breakpad_pid = pid_t;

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

// These structs and the callback below must be kept in sync with the
// corresponding Rust code in crash_helper_server/src/crash_generation.rs.
struct BreakpadProcessId {
  breakpad_pid pid;
};

using RustDumpCallback = void (*)(const void*, BreakpadProcessId,
                                  const ExtraCrashData*, const breakpad_char*);

struct BreakpadContext {
  RustDumpCallback callback;
  const void* generator;
};

using RustAuxvCallback = bool (*)(breakpad_pid, DirectAuxvDumpInfo*);

void onClientDumpRequestCallback(void* context, const ClientInfo& client_info,
                                 const breakpad_string& file_path) {
  BreakpadContext* breakpad_context = static_cast<BreakpadContext*>(context);
  RustDumpCallback callback = breakpad_context->callback;
  BreakpadProcessId process_id = {
      .pid = client_info.pid(),
  };
  const ExtraCrashData* extra_data = client_info.extra_data();

  callback(breakpad_context->generator, process_id, extra_data,
           file_path.c_str());
}

bool getAuxvDumpInfo(RustAuxvCallback callback, GeckoChildID aId,
                     DirectAuxvDumpInfo* aAuxvInfo) {
  return callback(aId, aAuxvInfo);
}


extern "C" void* CrashGenerationServer_init(breakpad_init_type aBreakpadData,
                                            const breakpad_char* aMinidumpPath,
                                            BreakpadContext* aContext,
                                            RustAuxvCallback aAuxvCallback) {
  breakpad_string minidumpPath(aMinidumpPath);
  breakpad_init_type breakpadData = aBreakpadData;

  CrashGenerationServer* server = new CrashGenerationServer(
      breakpadData,
      [aAuxvCallback](GeckoChildID aId, DirectAuxvDumpInfo* aAuxvInfo) {
        return getAuxvDumpInfo(aAuxvCallback, aId, aAuxvInfo);
      },
      [aContext]([[maybe_unused]] void* dump_context,
                 const ClientInfo& aClientInfo,
                 const breakpad_string& aFilePath) {
        onClientDumpRequestCallback(aContext, aClientInfo, aFilePath);
      },
      /* dump_context */ nullptr, &minidumpPath);

  if (!server->Start()) {
    delete server;
    return nullptr;
  }

  return server;
}


extern "C" void CrashGenerationServer_shutdown(void* aServer) {
  CrashGenerationServer* server = static_cast<CrashGenerationServer*>(aServer);
  delete server;
}

extern "C" void CrashGenerationServer_set_path(
    void* aServer, const breakpad_char* aMinidumpPath) {
  CrashGenerationServer* server = static_cast<CrashGenerationServer*>(aServer);
  server->SetPath(aMinidumpPath);
}

struct MinidumpCallbackResult {
  breakpad_char* path;
  const size_t len;
};


using google_breakpad::MinidumpDescriptor;

bool WriteMinidumpCallback(const MinidumpDescriptor& aDescriptor,
                           void* aContext,
                           const mozilla::phc::AddrInfo* /*aAddrInfo*/,
                           bool aSucceeded) {
  if (aSucceeded) {
    MinidumpCallbackResult* result =
        reinterpret_cast<MinidumpCallbackResult*>(aContext);

    snprintf(result->path, result->len, "%s", aDescriptor.path());
  }

  return aSucceeded;
}

extern "C" bool WriteMinidumpForProcess(GeckoChildID aId, pid_t aProcess,
                                        pid_t aThread,
                                        RustAuxvCallback aAuxvCallback,
                                        const breakpad_char* aDumpPath,
                                        breakpad_char* aResultPath,
                                        size_t aResultPathLen) {
  MinidumpCallbackResult result{aResultPath, aResultPathLen};
  DirectAuxvDumpInfo auxv_info = {};
  DirectAuxvDumpInfo* auxv_info_ptr = &auxv_info;

  if (!getAuxvDumpInfo(aAuxvCallback, aId, auxv_info_ptr)) {
    auxv_info_ptr = nullptr;
  }

  breakpad_string dump_path(aDumpPath);

  bool res = ExceptionHandler::WriteMinidumpForChild(
      aProcess, aThread, auxv_info_ptr, dump_path, WriteMinidumpCallback,
      &result);

  return res;
}
