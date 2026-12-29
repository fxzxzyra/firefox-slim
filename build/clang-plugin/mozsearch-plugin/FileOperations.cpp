/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

#include "FileOperations.h"

#include <errno.h>
#include <fcntl.h>
#include <stdio.h>
#include <stdlib.h>
#include <sys/file.h>
#include <sys/stat.h>
#include <unistd.h>

// Make sure that all directories on path exist, excluding the final element of
// the path.
void ensurePath(std::string Path) {
  size_t Pos = 0;
  if (Path[0] == '/') {
    Pos++;
  }

  while ((Pos = Path.find('/', Pos)) != std::string::npos) {
    std::string Portion = Path.substr(0, Pos);
    if (!Portion.empty()) {
      int Err = mkdir(Portion.c_str(), 0775);
      if (Err == -1 && errno != EEXIST) {
        perror("mkdir failed");
        exit(1);
      }
    }

    Pos++;
  }
}

AutoLockFile::AutoLockFile(const std::string &SrcFile,
                           const std::string &DstFile)
    : Filename(DstFile), FileDescriptor(open(SrcFile.c_str(), O_RDONLY)) {
  if (FileDescriptor == -1) {
    return;
  }

  while (flock(FileDescriptor, LOCK_EX) == -1) {
    if (errno != EINTR) {
      close(FileDescriptor);
      FileDescriptor = -1;
      return;
    }
  }
}

AutoLockFile::~AutoLockFile() {
  if (FileDescriptor != -1) {
    close(FileDescriptor);
  }
}

bool AutoLockFile::success() { return FileDescriptor != -1; }

FILE *AutoLockFile::openTmp() {
  return fopen((Filename + ".tmp").c_str(), "wb");
}

bool AutoLockFile::moveTmp() {
  return rename((Filename + ".tmp").c_str(), Filename.c_str()) == 0;
}

std::string getAbsolutePath(const std::string &Filename) {
  char Full[4096];
  if (!realpath(Filename.c_str(), Full)) {
    return std::string("");
  }
  return std::string(Full);
}
