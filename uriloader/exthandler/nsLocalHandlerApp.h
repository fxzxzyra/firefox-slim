/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

#ifndef _nsLocalHandlerAppImpl_h_
#define _nsLocalHandlerAppImpl_h_

#include "nsString.h"
#include "nsIMIMEInfo.h"
#include "nsIFile.h"
#include "nsTArray.h"

class nsLocalHandlerApp final : public nsILocalHandlerApp {
 public:
  NS_DECL_ISUPPORTS
  NS_DECL_NSIHANDLERAPP
  NS_DECL_NSILOCALHANDLERAPP

  nsLocalHandlerApp() = default;

  // Pass a native file path or URI as a single argument.
  static nsresult Launch(nsIFile* aExecutable, const nsCString& aArgument);

 private:
  ~nsLocalHandlerApp() = default;

  nsString mName;
  nsString mDetailedDescription;
  nsTArray<nsString> mParameters;
  nsCOMPtr<nsIFile> mExecutable;
};

#endif  //  _nsLocalHandlerAppImpl_h_
