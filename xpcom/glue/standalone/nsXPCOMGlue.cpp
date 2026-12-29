/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

#include <dlfcn.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

#include "mozilla/Bootstrap.h"
#include "mozilla/FileUtils.h"
#include "mozilla/ScopeExit.h"
#include "mozilla/Try.h"
#include "mozilla/UniquePtr.h"
#include "mozilla/UniquePtrExtensions.h"
#include "nsXPCOMPrivate.h"

using namespace mozilla;

struct DependentLib {
  void* libHandle;
  DependentLib* next;
};

static DependentLib* sTop;

static Result<Ok, DLErrorType> LoadDependentLib(
    pathstr_t aDependentLib, LibLoadingStrategy aLibLoadingStrategy) {
  if (aLibLoadingStrategy == LibLoadingStrategy::ReadAhead) {
    ReadAheadLib(aDependentLib);
  }

  void* libHandle = dlopen(aDependentLib, RTLD_GLOBAL | RTLD_LAZY);
  if (!libHandle) {
    UniqueFreePtr<char> errMsg(strdup(dlerror()));
    fprintf(stderr, "XPCOMGlueLoad error for file %s:\n%s\n", aDependentLib,
            errMsg.get());
    return Err(std::move(errMsg));
  }

  sTop = new DependentLib{libHandle, sTop};
  return Ok();
}

static void XPCOMGlueUnload() {
  while (sTop) {
    dlclose(sTop->libHandle);

    DependentLib* temp = sTop;
    sTop = sTop->next;

    delete temp;
  }
}

static Result<Ok, BootstrapError> XPCOMGlueLoad(
    const char* aXPCOMFile, LibLoadingStrategy aLibLoadingStrategy) {
  if (!aXPCOMFile) {
    return Err(AsVariant(NS_ERROR_INVALID_ARG));
  }

  const char* lastSlash = strrchr(aXPCOMFile, '/');
  if (!lastSlash || strcmp(lastSlash + 1, XUL_DLL)) {
    return Err(AsVariant(NS_ERROR_FILE_INVALID_PATH));
  }

  const char* list = "dependentlibs.list";
  if (getenv("MOZ_RUN_GTEST")
#ifdef FUZZING
      || getenv("FUZZER")
#endif
  ) {
    list = "dependentlibs.list.gtest";
  }

  char xpcomDir[MAXPATHLEN];
  const size_t prefixLen = size_t(lastSlash - aXPCOMFile) + 1;
  if (prefixLen + strlen(list) >= sizeof(xpcomDir)) {
    return Err(AsVariant(NS_ERROR_FILE_NAME_TOO_LONG));
  }
  memcpy(xpcomDir, aXPCOMFile, prefixLen);
  char* cursor = xpcomDir + prefixLen;
  strcpy(cursor, list);
  const auto flist = fopen(xpcomDir, "r");
  if (!flist) {
    return Err(AsVariant(NS_ERROR_FAILURE));
  }

  const auto cleanup = MakeScopeExit([&]() { fclose(flist); });

  char buffer[MAXPATHLEN];

  while (fgets(buffer, sizeof(buffer), flist)) {
    size_t len = strcspn(buffer, "\n");
    if (!len || *buffer == '#') {
      continue;
    }
    if (prefixLen + len >= sizeof(xpcomDir)) {
      XPCOMGlueUnload();
      return Err(AsVariant(NS_ERROR_FILE_NAME_TOO_LONG));
    }
    memcpy(cursor, buffer, len);
    cursor[len] = '\0';
    auto result = LoadDependentLib(xpcomDir, aLibLoadingStrategy);
    if (result.isErr()) {
      XPCOMGlueUnload();
      return Err(AsVariant(result.unwrapErr()));
    }
  }
  return Ok();
}

#if defined(MOZ_WIDGET_GTK) && defined(MOZ_MEMORY)
#  define MOZ_GSLICE_INIT
#endif

#ifdef MOZ_GSLICE_INIT
#  include <glib.h>

class GSliceInit {
 public:
  GSliceInit() {
    mHadGSlice = bool(getenv("G_SLICE"));
    if (!mHadGSlice) {
      // Disable the slice allocator, since jemalloc already uses similar layout
      // algorithms, and using a sub-allocator tends to increase fragmentation.
      // This must be done before g_thread_init() is called.
      // glib >= 2.36 initializes g_slice as a side effect of its various static
      // initializers, so this needs to happen before glib is loaded, which is
      // this is hooked in XPCOMGlueStartup before libxul is loaded. This
      // relies on the main executable not depending on glib.
      setenv("G_SLICE", "always-malloc", 1);
    }
  }

  ~GSliceInit() {
    if (!mHadGSlice) {
      unsetenv("G_SLICE");
    }
  }

 private:
  bool mHadGSlice;
};
#endif

namespace mozilla {

BootstrapResult GetBootstrap(const char* aXPCOMFile,
                             LibLoadingStrategy aLibLoadingStrategy) {
#ifdef MOZ_GSLICE_INIT
  GSliceInit gSliceInit;
#endif

  MOZ_TRY(XPCOMGlueLoad(aXPCOMFile, aLibLoadingStrategy));

  if (!sTop) {
    return Err(AsVariant(NS_ERROR_NOT_AVAILABLE));
  }

  auto func = reinterpret_cast<GetBootstrapType>(
      dlsym(sTop->libHandle, "XRE_GetBootstrap"));
  if (!func) {
    return Err(AsVariant(NS_ERROR_NOT_AVAILABLE));
  }

  Bootstrap::UniquePtr b;
  (*func)(b);

  return b;
}

}  // namespace mozilla
