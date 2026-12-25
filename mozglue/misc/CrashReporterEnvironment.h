/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this file,
 * You can obtain one at http://mozilla.org/MPL/2.0/. */

#ifndef CRASHREPORTERENVIRONMENT_H_
#define CRASHREPORTERENVIRONMENT_H_

#include "mozilla/Types.h"

namespace CrashReporter {

MFBT_API bool CrashReporterIsEnabled(bool force = false);

}  // namespace CrashReporter

#endif  // CRASHREPORTERENVIRONMENT_H_
