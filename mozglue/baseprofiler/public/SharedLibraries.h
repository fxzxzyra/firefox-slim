/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

#ifndef SHARED_LIBRARIES_H_
#define SHARED_LIBRARIES_H_

#include "mozilla/BaseProfiler.h"
#include "mozilla/JSONWriter.h"

#include <algorithm>
#include <iterator>
#include <stdint.h>
#include <string>
#include <tuple>
#include <utility>
#include <vector>

namespace IPC {
template <typename T>
struct ParamTraits;
}  // namespace IPC

class SharedLibrary {
 public:
  SharedLibrary(uintptr_t aStart, uintptr_t aEnd, uintptr_t aOffset,
                std::string aBreakpadId, std::string aCodeId,
                std::string aModuleName, std::string aModulePath)
      : mStart(aStart),
        mEnd(aEnd),
        mOffset(aOffset),
        mBreakpadId(std::move(aBreakpadId)),
        mCodeId(std::move(aCodeId)),
        mModuleName(std::move(aModuleName)),
        mModulePath(std::move(aModulePath)) {}

  uintptr_t GetStart() const { return mStart; }
  uintptr_t GetEnd() const { return mEnd; }
  uintptr_t GetOffset() const { return mOffset; }
  const std::string& GetBreakpadId() const { return mBreakpadId; }
  const std::string& GetCodeId() const { return mCodeId; }
  const std::string& GetModuleName() const { return mModuleName; }
  const std::string& GetModulePath() const { return mModulePath; }
  // Linux uses the ELF module itself for symbol lookup.
  const std::string& GetDebugName() const { return mModuleName; }
  const std::string& GetDebugPath() const { return mModulePath; }

  size_t SizeOf() const {
    return sizeof *this + mBreakpadId.length() + mCodeId.length() +
           mModuleName.length() + mModulePath.length();
  }

  SharedLibrary() : mStart{0}, mEnd{0}, mOffset{0} {}

 private:
  uintptr_t mStart;
  uintptr_t mEnd;
  uintptr_t mOffset;
  std::string mBreakpadId;
  // The complete ELF build ID, as a hex string.
  std::string mCodeId;
  std::string mModuleName;
  std::string mModulePath;

  friend struct IPC::ParamTraits<SharedLibrary>;
};

static bool CompareAddresses(const SharedLibrary& first,
                             const SharedLibrary& second) {
  return first.GetStart() < second.GetStart();
}

class SharedLibraryInfo {
 public:
  MFBT_API static SharedLibraryInfo GetInfoForSelf();

  void AddSharedLibrary(SharedLibrary entry) {
    mEntries.push_back(std::move(entry));
  }

  void Append(SharedLibraryInfo&& aOther) {
    mEntries.insert(mEntries.end(),
                    std::make_move_iterator(aOther.mEntries.begin()),
                    std::make_move_iterator(aOther.mEntries.end()));
  }

  const SharedLibrary& GetEntry(size_t i) const { return mEntries[i]; }

  // Removes items in the range [first, last)
  // i.e. element at the "last" index is not removed
  void RemoveEntries(size_t first, size_t last) {
    mEntries.erase(mEntries.begin() + first, mEntries.begin() + last);
  }

  size_t GetSize() const { return mEntries.size(); }

  void SortByAddress() {
    std::sort(mEntries.begin(), mEntries.end(), CompareAddresses);
  }

  // Remove duplicate entries from the vector.
  //
  // Addresses and offsets can differ across processes for the same module.
  void DeduplicateEntries() {
    static auto cmpSort = [](const SharedLibrary& a, const SharedLibrary& b) {
      return std::tie(a.GetModuleName(), a.GetBreakpadId()) <
             std::tie(b.GetModuleName(), b.GetBreakpadId());
    };
    static auto cmpEqual = [](const SharedLibrary& a, const SharedLibrary& b) {
      return std::tie(a.GetModuleName(), a.GetBreakpadId()) ==
             std::tie(b.GetModuleName(), b.GetBreakpadId());
    };
    // std::unique requires the vector to be sorted first. It can only remove
    // consecutive duplicate elements.
    std::sort(mEntries.begin(), mEntries.end(), cmpSort);
    // Remove the duplicates since it's sorted now.
    mEntries.erase(std::unique(mEntries.begin(), mEntries.end(), cmpEqual),
                   mEntries.end());
  }

  void AppendToJSON(mozilla::JSONWriter& aWriter) const {
    auto safeJSInteger = [](uint64_t aValue) -> int64_t {
      constexpr uint64_t kMaxSafeInteger = (uint64_t{1} << 53) - 1;
      return aValue <= kMaxSafeInteger ? int64_t(aValue) : -1;
    };
    for (const auto& lib : mEntries) {
      aWriter.StartObjectElement();
      aWriter.IntProperty("start", safeJSInteger(lib.GetStart()));
      aWriter.IntProperty("end", safeJSInteger(lib.GetEnd()));
      aWriter.IntProperty("offset", safeJSInteger(lib.GetOffset()));
      aWriter.StringProperty("name", lib.GetModuleName());
      aWriter.StringProperty("path", lib.GetModulePath());
      aWriter.StringProperty("debugName", lib.GetDebugName());
      aWriter.StringProperty("debugPath", lib.GetDebugPath());
      aWriter.StringProperty("breakpadId", lib.GetBreakpadId());
      aWriter.StringProperty("codeId", lib.GetCodeId());
      aWriter.StringProperty("arch", "");
      aWriter.EndObject();
    }
  }

  size_t SizeOf() const {
    size_t size = 0;

    for (const auto& item : mEntries) {
      size += item.SizeOf();
    }

    return size;
  }

 private:
  std::vector<SharedLibrary> mEntries;

  friend struct IPC::ParamTraits<SharedLibraryInfo>;
};

#endif  // SHARED_LIBRARIES_H_
