/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

#include "gtest/gtest.h"
#include "nsDocShell.h"
#include "nsError.h"

TEST(TestDocShellFilterStatusForErrorPage, NetworkErrorsByFrame)
{
  for (bool isTopFrame : {true, false}) {
    for (bool useErrorPages : {true, false}) {
      EXPECT_EQ(nsDocShell::FilterStatusForErrorPage(
                    NS_ERROR_NET_RESET, nullptr, 0, isTopFrame, useErrorPages),
                NS_ERROR_NET_RESET);
      EXPECT_EQ(nsDocShell::FilterStatusForErrorPage(
                    NS_ERROR_PROXY_CONNECTION_REFUSED, nullptr, 0, isTopFrame,
                    useErrorPages),
                isTopFrame || useErrorPages ? NS_ERROR_PROXY_CONNECTION_REFUSED
                                            : NS_OK);
    }
  }
}
