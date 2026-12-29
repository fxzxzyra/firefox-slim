/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

#include "mozilla/ChromeProfilerCounter.h"

namespace mozilla {

ChromeProfilerCounter::ChromeProfilerCounter(const nsACString& aName,
                                             const nsACString& aCategory,
                                             const nsACString& aDescription)
    : BaseProfilerCount(nullptr, nullptr, nullptr),
      mNameStorage(aName),
      mCategoryStorage(aCategory),
      mDescriptionStorage(aDescription),
      mCount(0) {
  mLabel = mNameStorage.get();
  mCategory = mCategoryStorage.get();
  mDescription = mDescriptionStorage.get();
}

ChromeProfilerCounter::~ChromeProfilerCounter() = default;

size_t ChromeProfilerCounter::SizeOfIncludingThis(
    MallocSizeOf aMallocSizeOf) const {
  return aMallocSizeOf(this) +
         mNameStorage.SizeOfExcludingThisIfUnshared(aMallocSizeOf) +
         mCategoryStorage.SizeOfExcludingThisIfUnshared(aMallocSizeOf) +
         mDescriptionStorage.SizeOfExcludingThisIfUnshared(aMallocSizeOf);
}

BaseProfilerCount::CountSample ChromeProfilerCounter::Sample() {
  CountSample sample = {
      .count = mCount,
      .number = 0,
      .isSampleNew = true,
  };
  return sample;
}

}  // namespace mozilla
