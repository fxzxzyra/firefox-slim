/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

#ifndef mozilla_BinaryPath_h
#define mozilla_BinaryPath_h

#include "nsXPCOMPrivate.h"  // for MAXPATHLEN
#include <string.h>
#include <unistd.h>

#ifdef MOZILLA_INTERNAL_API
#  include "nsIFile.h"
#  include "nsString.h"
#endif

namespace mozilla {

class BinaryPath {
 public:
  static nsresult Get(char (&aResult)[MAXPATHLEN]) {
    ssize_t len = readlink("/proc/self/exe", aResult, sizeof(aResult));
    if (len < 0) {
      return NS_ERROR_FAILURE;
    }
    if (size_t(len) == sizeof(aResult)) {
      return NS_ERROR_FILE_NAME_TOO_LONG;
    }
    aResult[len] = '\0';

    // Linux appends this suffix when the running executable is replaced.
    constexpr char suffix[] = " (deleted)";
    constexpr size_t suffixLength = sizeof(suffix) - 1;
    if (size_t(len) > suffixLength &&
        !memcmp(aResult + len - suffixLength, suffix, suffixLength)) {
      aResult[len - suffixLength] = '\0';
    }
    return NS_OK;
  }

#ifdef MOZILLA_INTERNAL_API
  static nsresult GetFile(nsIFile** aResult) {
    char exePath[MAXPATHLEN];
    nsresult rv = Get(exePath);
    if (NS_FAILED(rv)) {
      return rv;
    }
    return NS_NewPathStringLocalFile(DependentPathString(exePath), aResult);
  }
#endif
};

}  // namespace mozilla

#endif /* mozilla_BinaryPath_h */
