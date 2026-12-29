/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

#include <dlfcn.h>
#include <elf.h>
#include <fcntl.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <unistd.h>

#include "mozilla/BaseProfilerMarkers.h"
#include "mozilla/Bootstrap.h"
#include "mozilla/ScopeExit.h"
#include "mozilla/Try.h"
#include "mozilla/UniquePtr.h"
#include "mozilla/UniquePtrExtensions.h"
#include "nsXPCOMPrivate.h"

using namespace mozilla;

static void ReadAheadLib(const char* aPath) {
  AUTO_BASE_PROFILER_MARKER_TEXT("ReadAheadLib", OTHER, {}, aPath);

  int fd = open(aPath, O_RDONLY | O_CLOEXEC);
  if (fd < 0) {
    return;
  }
  const auto closeFile = MakeScopeExit([fd] { close(fd); });

#ifdef __LP64__
  using Header = Elf64_Ehdr;
  using ProgramHeader = Elf64_Phdr;
  constexpr auto kClass = ELFCLASS64;
#else
  using Header = Elf32_Ehdr;
  using ProgramHeader = Elf32_Phdr;
  constexpr auto kClass = ELFCLASS32;
#endif

  // Only prefetch when the program headers fit in the first read.
  char buffer[4096];
  ssize_t bytesRead = read(fd, buffer, sizeof(buffer));
  if (bytesRead < static_cast<ssize_t>(sizeof(Header))) {
    return;
  }
  Header header;
  memcpy(&header, buffer, sizeof(header));
  if (memcmp(header.e_ident, ELFMAG, SELFMAG) ||
      header.e_ident[EI_CLASS] != kClass ||
      header.e_phentsize != sizeof(ProgramHeader) ||
      header.e_phoff > static_cast<size_t>(bytesRead) ||
      header.e_phnum > (bytesRead - header.e_phoff) / sizeof(ProgramHeader)) {
    return;
  }

  // Read up to the end of the last file-backed loadable segment.
  size_t end = 0;
  for (size_t i = 0; i < header.e_phnum; ++i) {
    ProgramHeader segment;
    memcpy(&segment, buffer + header.e_phoff + i * sizeof(segment),
           sizeof(segment));
    if (segment.p_type == PT_LOAD &&
        segment.p_offset + segment.p_filesz > end) {
      end = segment.p_offset + segment.p_filesz;
    }
  }
  if (end) {
    (void)posix_fadvise(fd, 0, end, POSIX_FADV_WILLNEED);
  }
}

struct DependentLib {
  void* libHandle;
  DependentLib* next;
};

static DependentLib* sTop;

static Result<Ok, DLErrorType> LoadDependentLib(
    const char* aDependentLib, LibLoadingStrategy aLibLoadingStrategy) {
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

namespace mozilla {

BootstrapResult GetBootstrap(const char* aXPCOMFile,
                             LibLoadingStrategy aLibLoadingStrategy) {
#if defined(MOZ_WIDGET_GTK) && defined(MOZ_MEMORY)
  // Older GLib versions initialize the slice allocator when libxul loads.
  // Use jemalloc directly unless the caller selected a different policy.
  const bool restoreSlice =
      !getenv("G_SLICE") && setenv("G_SLICE", "always-malloc", 0) == 0;
  const auto restoreEnv = MakeScopeExit([restoreSlice] {
    if (restoreSlice) {
      unsetenv("G_SLICE");
    }
  });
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
