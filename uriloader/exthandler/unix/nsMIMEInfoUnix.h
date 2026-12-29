/*
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

#ifndef nsMIMEInfoUnix_h_
#define nsMIMEInfoUnix_h_

#include "nsMIMEInfoImpl.h"

class nsMIMEInfoUnix : public nsMIMEInfoImpl {
 public:
  using nsMIMEInfoImpl::nsMIMEInfoImpl;

 protected:
  NS_IMETHOD GetHasDefaultHandler(bool* _retval) override;

  nsresult LoadUriInternal(nsIURI* aURI) override;

  nsresult LaunchDefaultWithFile(nsIFile* aFile) override;
};

#endif  // nsMIMEInfoUnix_h_
