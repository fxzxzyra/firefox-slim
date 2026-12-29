/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

#include "nsISystemProxySettings.h"
#include "mozilla/Components.h"
#include "mozilla/RefPtr.h"
#include "nsISupportsImpl.h"
#include "ProxyUtils.h"

using namespace mozilla;

class nsUnixSystemProxySettings final : public nsISystemProxySettings {
 public:
  NS_DECL_ISUPPORTS
  NS_DECL_NSISYSTEMPROXYSETTINGS

 private:
  ~nsUnixSystemProxySettings() = default;
};

NS_IMPL_ISUPPORTS(nsUnixSystemProxySettings, nsISystemProxySettings)

NS_IMETHODIMP
nsUnixSystemProxySettings::GetMainThreadOnly(bool* aMainThreadOnly) {
  *aMainThreadOnly = true;
  return NS_OK;
}

nsresult nsUnixSystemProxySettings::GetPACURI(nsACString& aResult) {
  aResult.Truncate();
  return NS_OK;
}

nsresult nsUnixSystemProxySettings::GetProxyForURI(const nsACString& /*aSpec*/,
                                                   const nsACString& aScheme,
                                                   const nsACString& aHost,
                                                   const int32_t aPort,
                                                   nsACString& aResult) {
  return mozilla::toolkit::system::GetProxyFromEnvironment(aScheme, aHost,
                                                           aPort, aResult);
}

NS_IMETHODIMP
nsUnixSystemProxySettings::GetSystemProxyDirect(bool* aResult) {
  *aResult = !mozilla::toolkit::system::HasProxyEnvVars();
  return NS_OK;
}

NS_IMPL_COMPONENT_FACTORY(nsUnixSystemProxySettings) {
  auto result = MakeRefPtr<nsUnixSystemProxySettings>();
  return result.forget().downcast<nsISupports>();
}
