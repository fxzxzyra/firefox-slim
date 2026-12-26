/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

#ifndef mozilla_net_DNSPacket_h_
#define mozilla_net_DNSPacket_h_

#include <functional>

#include "DNSByTypeRecord.h"
#include "mozilla/Maybe.h"
#include "nsString.h"
#include "nscore.h"

namespace mozilla {
namespace net {

class DNSPacket {
 public:
  static constexpr unsigned int MAX_SIZE = 3200;

  static nsresult EncodeHost(nsCString& aBody, const nsACString& aHost);
  nsresult DecodeHTTPS(const nsACString& aHost, nsCString& aCname,
                       TypeRecordResultType& aTypeResult, uint32_t& aTTL);

  void SetOriginHost(const Maybe<nsCString>& aHost) { mOriginHost = aHost; }

  // True when the last DecodeHTTPS() call returned an HTTPS AliasMode
  // (SvcPriority 0) record rather than a plain CNAME record. Only an
  // AliasMode TargetName has to be chased by the client (RFC 9460); a CNAME is
  // already resolved by the recursive resolver.
  bool CnameIsHTTPSAlias() const { return mCnameIsHTTPSAlias; }

  nsresult FillBuffer(std::function<int(unsigned char response[MAX_SIZE])>&&);

 private:
  nsresult PassQName(unsigned int& index, const unsigned char* aBuffer);
  static nsresult GetQname(nsACString& aQname, unsigned int& aIndex,
                           const unsigned char* aBuffer,
                           unsigned int aBodySize);
  static nsresult ParseHTTPS(uint16_t aRDLen, struct SVCB& aParsed,
                             unsigned int aIndex, const unsigned char* aBuffer,
                             unsigned int aBodySize,
                             const nsACString& aOriginHost);
  static nsresult ParseSvcParam(unsigned int svcbIndex, uint16_t key,
                                SvcFieldValue& field, uint16_t length,
                                const unsigned char* aBuffer);

  // The response buffer.
  unsigned char mResponse[MAX_SIZE]{};
  unsigned int mBodySize = 0;
  Maybe<nsCString> mOriginHost;
  bool mCnameIsHTTPSAlias = false;
};

}  // namespace net
}  // namespace mozilla

#endif  // mozilla_net_DNSPacket_h_
