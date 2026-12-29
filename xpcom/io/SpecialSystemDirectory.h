/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

#ifndef SPECIALSYSTEMDIRECTORY_H_
#define SPECIALSYSTEMDIRECTORY_H_

#include "nsIFile.h"
#include "nscore.h"

enum SystemDirectories {
  OS_TemporaryDirectory = 2,
  OS_CurrentWorkingDirectory = 4,

  Unix_HomeDirectory = 303,
  Unix_XDG_Desktop = 304,
  Unix_XDG_Documents = 305,
  Unix_XDG_Download = 306,
  Unix_SystemConfigDirectory = 307,
};

nsresult GetSpecialSystemDirectory(SystemDirectories aSystemDirectory,
                                   nsIFile** aFile);

#endif
