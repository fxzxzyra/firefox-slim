/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

#include <fstream>
#include <string>

#include "TransportSecurityInfo.h"
#include "gtest/gtest.h"
#include "mozilla/Base64.h"
#include "nsNSSCertificate.h"

using namespace mozilla;
using namespace mozilla::psm;

class TransportSecurityInfoTest : public ::testing::Test {
 protected:
  void SetUp() override {
    std::ifstream input("short-write-server.pem");
    ASSERT_TRUE(input.good());
    nsCString base64;
    std::string line;
    while (std::getline(input, line)) {
      if (line.rfind("-----", 0) != 0) {
        base64.Append(line.c_str());
      }
    }
    nsCString der;
    ASSERT_EQ(NS_OK, Base64Decode(base64, der));
    mDER.AppendElements(reinterpret_cast<const uint8_t*>(der.get()),
                        der.Length());
    mCert = new nsNSSCertificate(mDER.Clone());
  }

  already_AddRefed<TransportSecurityInfo> MakeSecurityInfo(bool handshake) {
    nsTArray<RefPtr<nsIX509Cert>> certificates;
    nsTArray<RefPtr<nsIX509Cert>> chain;
    nsCOMPtr<nsIX509Cert> serverCert;
    if (handshake) {
      serverCert = mCert;
      certificates.AppendElement(mCert.get());
      chain.AppendElement(mCert.get());
      chain.AppendElement(mCert.get());
    }
    return MakeAndAddRef<TransportSecurityInfo>(
        0x1234, -42, std::move(certificates), serverCert, std::move(chain),
        handshake ? Some<uint16_t>(0x1301) : Nothing(),
        handshake ? Some(nsCString("x25519")) : Nothing(),
        handshake ? Some(nsCString("rsa_pss_rsae_sha256")) : Nothing(),
        handshake ? Some<uint16_t>(nsITransportSecurityInfo::TLS_VERSION_1_3)
                  : Nothing(),
        nsITransportSecurityInfo::CERTIFICATE_TRANSPARENCY_POLICY_COMPLIANT,
        handshake ? Some(true) : Nothing(),
        handshake ? Some(false) : Nothing(), Nothing(), true,
        handshake ? Some(true) : Nothing(), handshake, "h2"_ns, true, true,
        "peer.example"_ns);
  }

  nsCOMPtr<nsIX509Cert> mCert;
  nsTArray<uint8_t> mDER;
};

TEST_F(TransportSecurityInfoTest, HandshakeRoundTrip) {
  RefPtr<TransportSecurityInfo> original = MakeSecurityInfo(true);
  nsCString serialized;
  ASSERT_EQ(NS_OK, original->ToString(serialized));
  nsCOMPtr<nsITransportSecurityInfo> decoded;
  ASSERT_EQ(NS_OK,
            TransportSecurityInfo::Read(serialized, getter_AddRefs(decoded)));
  ASSERT_TRUE(decoded);

  uint32_t state;
  ASSERT_EQ(NS_OK, decoded->GetSecurityState(&state));
  EXPECT_EQ(0x1234U, state);
  int32_t error;
  ASSERT_EQ(NS_OK, decoded->GetErrorCode(&error));
  EXPECT_EQ(-42, error);
  uint16_t transparency;
  ASSERT_EQ(NS_OK, decoded->GetCertificateTransparencyStatus(&transparency));
  EXPECT_EQ(nsITransportSecurityInfo::CERTIFICATE_TRANSPARENCY_POLICY_COMPLIANT,
            transparency);
  nsCString value;
  ASSERT_EQ(NS_OK, decoded->GetKeaGroupName(value));
  EXPECT_EQ("x25519"_ns, value);
  ASSERT_EQ(NS_OK, decoded->GetSignatureSchemeName(value));
  EXPECT_EQ("rsa_pss_rsae_sha256"_ns, value);
  ASSERT_EQ(NS_OK, decoded->GetNegotiatedNPN(value));
  EXPECT_EQ("h2"_ns, value);
  ASSERT_EQ(NS_OK, decoded->GetPeerId(value));
  EXPECT_EQ("peer.example"_ns, value);
  uint16_t protocol;
  ASSERT_EQ(NS_OK, decoded->GetProtocolVersion(&protocol));
  EXPECT_EQ(nsITransportSecurityInfo::TLS_VERSION_1_3, protocol);
  bool flag;
  ASSERT_EQ(NS_OK, decoded->GetIsAcceptedEch(&flag));
  EXPECT_TRUE(flag);
  ASSERT_EQ(NS_OK, decoded->GetIsDelegatedCredential(&flag));
  EXPECT_FALSE(flag);
  ASSERT_EQ(NS_OK, decoded->GetIsExtendedValidation(&flag));
  EXPECT_TRUE(flag);
  ASSERT_EQ(NS_OK, decoded->GetMadeOCSPRequests(&flag));
  EXPECT_TRUE(flag);
  ASSERT_EQ(NS_OK, decoded->GetResumed(&flag));
  EXPECT_TRUE(flag);
  ASSERT_EQ(NS_OK, decoded->GetIsBuiltCertChainRootBuiltInRoot(&flag));
  EXPECT_TRUE(flag);

  nsCOMPtr<nsIX509Cert> serverCert;
  ASSERT_EQ(NS_OK, decoded->GetServerCert(getter_AddRefs(serverCert)));
  ASSERT_TRUE(serverCert);
  nsTArray<uint8_t> der;
  ASSERT_EQ(NS_OK, serverCert->GetRawDER(der));
  EXPECT_EQ(mDER, der);
  nsTArray<RefPtr<nsIX509Cert>> certificates;
  ASSERT_EQ(NS_OK, decoded->GetHandshakeCertificates(certificates));
  ASSERT_EQ(1U, certificates.Length());
  ASSERT_EQ(NS_OK, certificates[0]->GetRawDER(der));
  EXPECT_EQ(mDER, der);
  ASSERT_EQ(NS_OK, decoded->GetSucceededCertChain(certificates));
  ASSERT_EQ(2U, certificates.Length());
  for (const auto& cert : certificates) {
    ASSERT_EQ(NS_OK, cert->GetRawDER(der));
    EXPECT_EQ(mDER, der);
  }
  nsCString reserialized;
  ASSERT_EQ(NS_OK, decoded->ToString(reserialized));
  EXPECT_EQ(serialized, reserialized);
}

TEST_F(TransportSecurityInfoTest, NoHandshakeRoundTrip) {
  RefPtr<TransportSecurityInfo> original = MakeSecurityInfo(false);
  nsCString serialized;
  ASSERT_EQ(NS_OK, original->ToString(serialized));
  nsCOMPtr<nsITransportSecurityInfo> decoded;
  ASSERT_EQ(NS_OK,
            TransportSecurityInfo::Read(serialized, getter_AddRefs(decoded)));
  ASSERT_TRUE(decoded);
  uint16_t protocol;
  EXPECT_EQ(NS_ERROR_NOT_AVAILABLE, decoded->GetProtocolVersion(&protocol));
  bool flag;
  EXPECT_EQ(NS_ERROR_NOT_AVAILABLE, decoded->GetIsAcceptedEch(&flag));
  EXPECT_EQ(NS_ERROR_NOT_AVAILABLE, decoded->GetIsDelegatedCredential(&flag));
  EXPECT_EQ(NS_ERROR_NOT_AVAILABLE, decoded->GetIsExtendedValidation(&flag));
  nsCString value;
  EXPECT_EQ(NS_ERROR_NOT_CONNECTED, decoded->GetNegotiatedNPN(value));
  nsCOMPtr<nsIX509Cert> cert;
  ASSERT_EQ(NS_OK, decoded->GetServerCert(getter_AddRefs(cert)));
  EXPECT_FALSE(cert);
  nsTArray<RefPtr<nsIX509Cert>> certificates;
  ASSERT_EQ(NS_OK, decoded->GetHandshakeCertificates(certificates));
  EXPECT_TRUE(certificates.IsEmpty());
  ASSERT_EQ(NS_OK, decoded->GetSucceededCertChain(certificates));
  EXPECT_TRUE(certificates.IsEmpty());
  nsCString reserialized;
  ASSERT_EQ(NS_OK, decoded->ToString(reserialized));
  EXPECT_EQ(serialized, reserialized);
}

TEST_F(TransportSecurityInfoTest, RejectMalformedData) {
  RefPtr<TransportSecurityInfo> original = MakeSecurityInfo(true);
  nsCString serialized;
  ASSERT_EQ(NS_OK, original->ToString(serialized));
  nsCString binary;
  ASSERT_EQ(NS_OK, Base64Decode(serialized, binary));
  nsCString truncated(binary);
  truncated.Truncate(truncated.Length() - 1);
  ASSERT_EQ(NS_OK, Base64Encode(truncated, serialized));
  nsCOMPtr<nsITransportSecurityInfo> decoded;
  EXPECT_TRUE(NS_FAILED(
      TransportSecurityInfo::Read(serialized, getter_AddRefs(decoded))));
  EXPECT_FALSE(decoded);
  binary.BeginWriting()[0] ^= 1;
  ASSERT_EQ(NS_OK, Base64Encode(binary, serialized));
  EXPECT_EQ(NS_ERROR_UNEXPECTED,
            TransportSecurityInfo::Read(serialized, getter_AddRefs(decoded)));
  EXPECT_FALSE(decoded);
}
