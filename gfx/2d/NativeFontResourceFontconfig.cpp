/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

#include "NativeFontResourceFontconfig.h"

#include "UnscaledFontFreeType.h"

namespace mozilla::gfx {

NativeFontResourceFontconfig::NativeFontResourceFontconfig(
    RefPtr<FontData>&& aFontData)
    : NativeFontResource(aFontData->Length()), mFontData(std::move(aFontData)) {}

already_AddRefed<NativeFontResourceFontconfig>
NativeFontResourceFontconfig::Create(const uint8_t* aFontData,
                                   uint32_t aDataLength) {
  if (!aFontData || !aDataLength) {
    return nullptr;
  }
  auto* fontData = static_cast<uint8_t*>(malloc(aDataLength));
  if (!fontData) {
    return nullptr;
  }
  memcpy(fontData, aFontData, aDataLength);

  RefPtr<FontData> data = MakeRefPtr<FontData>(
      std::move(static_cast<const uint8_t*>(fontData)), aDataLength);
  RefPtr<NativeFontResourceFontconfig> resource =
      new NativeFontResourceFontconfig(std::move(data));
  return resource.forget();
}

already_AddRefed<UnscaledFont> NativeFontResourceFontconfig::CreateUnscaledFont(
    uint32_t aIndex, const uint8_t* aInstanceData,
    uint32_t aInstanceDataLength) {
  if (RefPtr<SharedFTFace> face =
          Factory::NewSharedFTFaceFromData(mFontData, 0)) {
    return MakeAndAddRef<UnscaledFontFontconfig>(std::move(face));
  }
  return nullptr;
}

}  // namespace mozilla::gfx
