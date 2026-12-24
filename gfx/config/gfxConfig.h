/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */
#ifndef mozilla_gfx_config_gfxConfig_h
#define mozilla_gfx_config_gfxConfig_h

#include <functional>

#include "gfxFeature.h"
#include "mozilla/Assertions.h"
#include "mozilla/EnumSet.h"
#include "mozilla/Maybe.h"

namespace mozilla {
namespace gfx {

// Defined in GraphicsMessages.ipdlh.
class DevicePrefs;
class FeatureFailure;

// Manages the history and state of a graphics feature. The flow of a feature
// is:
//   - A default value, set by all.js, or gfxPlatform.
//   - A user value, set by an external value or user pref.
//   - An environment value, determined by system/hardware factors or
//   nsIGfxInfo.
//   - A runtime value, determined by any failures encountered after enabling
//     the feature.
//
// Each state change for a feature is recorded in this class.
class gfxConfig {
 public:
  // Return the full state history of a feature.
  static FeatureState& GetFeature(Feature aFeature);

  // Query whether a parameter is enabled, taking into account any user or
  // runtime overrides. The algorithm works as follow:
  //
  //  1. If a runtime decision disabled the feature, return false.
  //  2. If the user force-enabled the feature, return true.
  //  3. If the environment disabled the feature, return false.
  //  4. If the user specified a decision, return it.
  //  5. Return the base setting for the feature.
  static bool IsEnabled(Feature aFeature);

  // Query the history of a parameter. ForcedOnByUser returns whether or not
  // the user specifically used a "force" preference to enable the parameter.
  static bool IsForcedOnByUser(Feature aFeature);

  // Query the status value of a parameter. This is computed similar to
  // IsEnabled:
  //
  //  1. If a runtime failure was set, return it.
  //  2. If the user force-enabled the feature, return ForceEnabled.
  //  3. If an environment status was set, return it.
  //  4. If a user status was set, return it.
  //  5. Return the default status.
  static FeatureStatus GetValue(Feature aFeature);

  // Initialize the base value of a parameter. The return value is aEnable.
  static bool SetDefault(Feature aFeature, bool aEnable,
                         FeatureStatus aDisableStatus,
                         const char* aDisableMessage);
  static void EnableByDefault(Feature aFeature);

  // Inherit a computed value from another process.
  static void Inherit(Feature aFeature, FeatureStatus aStatus);

  // Inherit a set of computed values from another process.
  static void Inherit(EnumSet<Feature> aFeatures,
                      const DevicePrefs& aDevicePrefs);

  // Set a environment status that overrides both the default and user
  // statuses; this should be used to disable features based on system
  // or hardware problems that can be determined up-front. The only
  // status that can override this decision is the user force-enabling
  // the feature.
  static void Disable(Feature aFeature, FeatureStatus aStatus,
                      const char* aMessage,
                      const nsACString& aFailureId = ""_ns);

  // Disable a parameter based on a runtime decision. This permanently
  // disables the feature, since runtime decisions override all other
  // decisions.
  static void SetFailed(Feature aFeature, FeatureStatus aStatus,
                        const char* aMessage,
                        const nsACString& aFailureId = ""_ns);

  // Force a feature to be disabled permanently. This is the same as
  // SetFailed(), but the name may be clearer depending on the context.
  static void ForceDisable(Feature aFeature, FeatureStatus aStatus,
                           const char* aMessage,
                           const nsACString& aFailureId = ""_ns) {
    SetFailed(aFeature, aStatus, aMessage, aFailureId);
  }

  // Set a user status that overrides the base value (but not runtime value)
  // of a parameter.
  static void UserForceEnable(Feature aFeature, const char* aMessage);
  static void UserDisable(Feature aFeature, const char* aMessage,
                          const nsACString& aFailureId = ""_ns);

  // Run a callback for each initialized FeatureState.
  typedef std::function<void(const char* aName, const char* aDescription,
                             FeatureState& aFeature)>
      FeatureIterCallback;
  static void ForEachFeature(const FeatureIterCallback& aCallback);

  static void ImportChange(Feature aFeature,
                           const Maybe<FeatureFailure>& aChange);

  static void Init();
  static void Shutdown();

 private:
  FeatureState& GetState(Feature aFeature) {
    MOZ_ASSERT(size_t(aFeature) < kNumFeatures);
    return mFeatures[size_t(aFeature)];
  }
  const FeatureState& GetState(Feature aFeature) const {
    MOZ_ASSERT(size_t(aFeature) < kNumFeatures);
    return mFeatures[size_t(aFeature)];
  }

 private:
  static const size_t kNumFeatures = size_t(Feature::NumValues);

 private:
  FeatureState mFeatures[kNumFeatures];
};

}  // namespace gfx
}  // namespace mozilla

#endif  // mozilla_gfx_config_gfxConfig_h
