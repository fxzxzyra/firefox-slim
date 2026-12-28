/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

#include "HalInternal.h"

#include <cmath>
#include <gio/gio.h>
#include <utility>

#include "mozilla/GRefPtr.h"
#include "mozilla/GUniquePtr.h"
#include "mozilla/StaticPtr.h"
#include "mozilla/dom/battery/Constants.h"
#include "mozilla/widget/AsyncDBus.h"
#include "nsThreadUtils.h"

namespace mozilla::hal_impl {

namespace {

using namespace mozilla::dom::battery;

enum class PowerState : uint32_t {
  Unknown = 0,
  Charging = 1,
  Discharging = 2,
  Empty = 3,
  FullyCharged = 4,
  PendingCharge = 5,
  PendingDischarge = 6,
};

RefPtr<GVariant> ReadProperty(GDBusProxy* aProxy, const char* aName,
                              const GVariantType* aType) {
  RefPtr<GVariant> value =
      dont_AddRef(g_dbus_proxy_get_cached_property(aProxy, aName));
  if (!value || !g_variant_is_of_type(value, aType)) {
    return nullptr;
  }
  return value;
}

hal::BatteryInformation ReadBatteryInfo(GDBusProxy* aProxy) {
  const hal::BatteryInformation defaults(kDefaultLevel, kDefaultCharging,
                                         kDefaultRemainingTime);
  auto present = ReadProperty(aProxy, "IsPresent", G_VARIANT_TYPE_BOOLEAN);
  if (!present || !g_variant_get_boolean(present)) {
    return defaults;
  }

  auto state = ReadProperty(aProxy, "State", G_VARIANT_TYPE_UINT32);
  if (!state) {
    return defaults;
  }
  bool charging = kDefaultCharging;
  switch (static_cast<PowerState>(g_variant_get_uint32(state))) {
    case PowerState::FullyCharged:
      return defaults;
    case PowerState::Charging:
    case PowerState::PendingCharge:
      charging = true;
      break;
    case PowerState::Discharging:
    case PowerState::Empty:
    case PowerState::PendingDischarge:
      charging = false;
      break;
    case PowerState::Unknown:
    default:
      return defaults;
  }

  auto percentage = ReadProperty(aProxy, "Percentage", G_VARIANT_TYPE_DOUBLE);
  if (!percentage) {
    return defaults;
  }
  const double percent = g_variant_get_double(percentage);
  if (!(percent >= 0 && percent <= 100)) {
    return defaults;
  }
  const double level = std::round(percent) * 0.01;
  if (charging && level == 1.0) {
    return defaults;
  }

  auto time = ReadProperty(aProxy, charging ? "TimeToFull" : "TimeToEmpty",
                           G_VARIANT_TYPE_INT64);
  double remaining = time ? g_variant_get_int64(time) : 0;
  return hal::BatteryInformation(
      level, charging, remaining > 0 ? remaining : kUnknownRemainingTime);
}

void OnPropertiesChanged(GDBusProxy* aProxy, GVariant*, gchar**, gpointer) {
  hal::NotifyBatteryChange(ReadBatteryInfo(aProxy));
}

struct BatteryMonitor {
  RefPtr<GCancellable> mCancellable = dont_AddRef(g_cancellable_new());
  RefPtr<GDBusProxy> mProxy;
  gulong mHandler = 0;

  ~BatteryMonitor() {
    g_cancellable_cancel(mCancellable);
    if (mHandler) {
      g_signal_handler_disconnect(mProxy.get(), mHandler);
    }
  }
};

StaticAutoPtr<BatteryMonitor> sBatteryMonitor;

}  // namespace

void StartBatteryMonitoring() {
  MOZ_ASSERT(!sBatteryMonitor);
  sBatteryMonitor = new BatteryMonitor();
  // UPower's display device aggregates the batteries and follows hotplug.
  widget::CreateDBusProxyForBus(
      G_BUS_TYPE_SYSTEM, G_DBUS_PROXY_FLAGS_NONE, nullptr,
      "org.freedesktop.UPower", "/org/freedesktop/UPower/devices/DisplayDevice",
      "org.freedesktop.UPower.Device", sBatteryMonitor->mCancellable)
      ->Then(
          GetCurrentSerialEventTarget(), __func__,
          [cancel =
               sBatteryMonitor->mCancellable](RefPtr<GDBusProxy>&& aProxy) {
            if (g_cancellable_is_cancelled(cancel)) {
              return;
            }
            sBatteryMonitor->mProxy = std::move(aProxy);
            auto* proxy = sBatteryMonitor->mProxy.get();
            sBatteryMonitor->mHandler =
                g_signal_connect(proxy, "g-properties-changed",
                                 G_CALLBACK(OnPropertiesChanged), nullptr);
            hal::NotifyBatteryChange(ReadBatteryInfo(proxy));
          },
          [](GUniquePtr<GError>&& aError) {
            if (!g_error_matches(aError.get(), G_IO_ERROR,
                                 G_IO_ERROR_CANCELLED)) {
              g_warning("Failed to connect to UPower: %s", aError->message);
            }
          });
}

void StopBatteryMonitoring() { sBatteryMonitor = nullptr; }

}  // namespace mozilla::hal_impl
