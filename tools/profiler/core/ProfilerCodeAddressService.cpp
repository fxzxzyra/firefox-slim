/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

#include "ProfilerCodeAddressService.h"

#include "platform.h"
#include "mozilla/BinarySearch.h"
#include "mozilla/StackWalk.h"

using namespace mozilla;

bool SymbolTable::GetSymbol(uint32_t aOffset, nsACString& aResult) const {
  size_t index;
  const bool exact = BinarySearch(mAddrs, 0, mAddrs.Length(), aOffset, &index);
  if (!exact) {
    if (index == 0) {
      return false;
    }
    --index;
  }

  const auto* strings = reinterpret_cast<const char*>(mBuffer.Elements());
  aResult.Assign(strings + mIndex[index], mIndex[index + 1] - mIndex[index]);
  return true;
}

static char* SearchSymbolTable(const SymbolTable& aTable, uint32_t aOffset) {
  nsCString symbol;
  if (!aTable.GetSymbol(aOffset, symbol)) {
    return nullptr;
  }

  // First try demangling as a Rust identifier.
  char demangled[1024];
  if (!profiler_demangle_rust(symbol.get(), demangled, std::size(demangled))) {
    // Then as a C++ identifier.
    DemangleSymbol(symbol.get(), demangled, std::size(demangled));
  }
  demangled[std::size(demangled) - 1] = '\0';

  // Use the mangled name if we didn't successfully demangle.
  return strdup(demangled[0] != '\0' ? demangled : symbol.get());
}

bool ProfilerCodeAddressService::GetFunction(const void* aPc,
                                             nsACString& aResult) {
  Entry& entry = GetEntry(aPc);

  // dladdr may use the mapped image start as its base, whereas ELF symbols
  // use virtual addresses. Resolve the PC through the same load ranges used
  // in the profile's shared-library metadata, including non-PIE executables.
  if (!entry.mFunction) {
    const auto pc = reinterpret_cast<uintptr_t>(aPc);
    for (size_t i = 0; i < mLibraries.GetSize(); ++i) {
      const auto& library = mLibraries.GetEntry(i);
      if (pc < library.GetStart() || pc >= library.GetEnd()) {
        continue;
      }
      const uintptr_t address = pc - library.GetStart() + library.GetOffset();
      // The compact symbol table stores 32-bit ELF virtual addresses.
      if (address <= UINT32_MAX) {
        auto p = mSymbolTables.lookupForAdd(entry.mLibrary);
        if (!p) {
          if (!mSymbolTables.add(p, entry.mLibrary, SymbolTable())) {
            MOZ_CRASH("ProfilerCodeAddressService OOM");
          }
          profiler_get_symbol_table(library.GetDebugPath().c_str(),
                                    library.GetBreakpadId().c_str(),
                                    &p->value());
        }
        entry.mFunction =
            SearchSymbolTable(p->value(), static_cast<uint32_t>(address));
      }
      break;
    }
  }

  if (!entry.mFunction || entry.mFunction[0] == '\0') {
    return false;
  }

  aResult = nsDependentCString(entry.mFunction);
  return true;
}
