/*
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

#ifndef KeychainSecret_h
#define KeychainSecret_h

#include "CoreFoundation/CFBase.h"

template <typename T>
class ScopedCFType {
 public:
  explicit ScopedCFType(T value) : mValue(value) {}

  MOZ_IMPLICIT ScopedCFType(decltype(nullptr)) : mValue(nullptr) {}

  ~ScopedCFType() {
    if (mValue) {
      CFRelease((CFTypeRef)mValue);
    }
  }

  T get() { return mValue; }

  explicit operator bool() const { return mValue != nullptr; }

 private:
  T mValue;
};

#endif  // KeychainSecret_h
