/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

#ifndef nsgnomeshellservice_h_
#define nsgnomeshellservice_h_

#include "nsIGNOMEShellService.h"
#include "nsISupportsImpl.h"
#include "nsIToolkitShellService.h"
#include "nsString.h"
#ifdef MOZ_ENABLE_DBUS
#  include "nsGNOMEShellSearchProvider.h"
#endif

class nsIGIOService;

class nsGNOMEShellService final : public nsIToolkitShellService,
                                  public nsIGNOMEShellService {
 public:
  nsGNOMEShellService() = default;

  NS_DECL_ISUPPORTS
  NS_DECL_NSITOOLKITSHELLSERVICE
  NS_DECL_NSISHELLSERVICE
  NS_DECL_NSIGNOMESHELLSERVICE

  nsresult Init();

 private:
  ~nsGNOMEShellService() = default;

  nsresult CheckDefaultBrowser(bool* aIsDefaultBrowser);
  bool KeyMatchesAppName(const char* aKeyValue) const;
  bool CheckHandlerMatchesAppName(const nsACString& handler) const;
  bool IsDefaultForSchemeHelper(const nsACString& aScheme,
                                nsIGIOService* giovfs) const;

#ifdef MOZ_ENABLE_DBUS
  nsGNOMEShellSearchProvider mSearchProvider;
#endif
  bool mUseLocaleFilenames;
  nsCString mAppPath;
};

#endif  // nsgnomeshellservice_h_
