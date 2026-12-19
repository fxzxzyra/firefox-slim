/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

#ifndef mozilla_gfx_NativeFontResourceFontconfig_h
#define mozilla_gfx_NativeFontResourceFontconfig_h

#include "2D.h"

namespace mozilla::gfx {

class NativeFontResourceFontconfig final : public NativeFontResource {
 public:
  MOZ_DECLARE_REFCOUNTED_VIRTUAL_TYPENAME(NativeFontResourceFontconfig, override)

  static already_AddRefed<NativeFontResourceFontconfig> Create(
      const uint8_t* aFontData, uint32_t aDataLength);

  already_AddRefed<UnscaledFont> CreateUnscaledFont(
      uint32_t aIndex, const uint8_t* aInstanceData,
      uint32_t aInstanceDataLength) final;

 private:
  explicit NativeFontResourceFontconfig(RefPtr<FontData>&& aFontData);

  RefPtr<FontData> mFontData;
};

}  // namespace mozilla::gfx

#endif  // mozilla_gfx_NativeFontResourceFontconfig_h
