/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */
#ifndef mozilla_gfx_config_gfxConfigManager_h
#define mozilla_gfx_config_gfxConfigManager_h

#include "mozilla/Maybe.h"
#include "nsCOMPtr.h"
#include "nsIGfxInfo.h"

namespace mozilla {
namespace gfx {

class FeatureState;

class gfxConfigManager {
 public:
  void Init();

  void ConfigureWebRender();
  void ConfigureFromBlocklist(long aFeature, FeatureState* aFeatureState);

 protected:
  void EmplaceUserPref(const char* aPrefName, Maybe<bool>& aValue);

  nsCOMPtr<nsIGfxInfo> mGfxInfo;

  FeatureState* mFeatureWr = nullptr;
  FeatureState* mFeatureWrCompositor = nullptr;
  FeatureState* mFeatureWrPartial = nullptr;
  FeatureState* mFeatureWrShaderCache = nullptr;
  FeatureState* mFeatureWrOptimizedShaders = nullptr;
  FeatureState* mFeatureWrScissoredCacheClears = nullptr;

  FeatureState* mFeatureHwCompositing = nullptr;
  FeatureState* mFeatureGLNorm16Textures = nullptr;

  /**
   * Prefs
   */
  Maybe<bool> mWrCompositorEnabled;
  bool mWrForceEnabled = false;
  bool mWrSoftwareForceEnabled = false;
  bool mWrCompositorForceEnabled = false;
  bool mWrForcePartialPresent = false;
  bool mWrPartialPresent = false;
  Maybe<bool> mWrShaderCache;
  bool mWrOptimizedShaders = false;
  bool mWrScissoredCacheClearsEnabled = false;
  bool mWrScissoredCacheClearsForceEnabled = false;

  /**
   * Environment variables
   */
  bool mWrEnvForceEnabled = false;

  /**
   * System support
   */
  bool mSafeMode = false;
};

}  // namespace gfx
}  // namespace mozilla

#endif  // mozilla_gfx_config_gfxConfigManager_h
