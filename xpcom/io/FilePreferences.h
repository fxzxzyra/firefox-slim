/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

#ifndef XPCOM_IO_FILEPREFERENCES_H_
#define XPCOM_IO_FILEPREFERENCES_H_

#include "nsAString.h"

namespace mozilla {
namespace FilePreferences {

void InitPrefs();

bool IsAllowedPath(const nsACString& aFilePath);


extern const char kPathSeparator;


}  // namespace FilePreferences
}  // namespace mozilla

#endif  // XPCOM_IO_FILEPREFERENCES_H_
