/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this file,
 * You can obtain one at http://mozilla.org/MPL/2.0/. */

#ifndef DOM_MEDIA_WEBRTC_SDP_SDPPARSER_H_
#define DOM_MEDIA_WEBRTC_SDP_SDPPARSER_H_

#include <cstddef>
#include <string>
#include <utility>
#include <vector>

#include "mozilla/UniquePtr.h"
#include "sdp/Sdp.h"
#include "sdp/SdpLog.h"

namespace mozilla {

class SdpParser final {
 public:
  class Results {
   public:
    UniquePtr<mozilla::Sdp>& Sdp() { return mSdp; }
    const auto& Errors() const { return mErrors; }

    void AddParseError(size_t line, const std::string& message) {
      MOZ_LOG_FMT(SdpLog, LogLevel::Error, "SIPCC: parser error {}, at line {}",
                  message.c_str(), line);
      mErrors.emplace_back(line, message);
    }

   private:
    friend class SdpParser;
    UniquePtr<mozilla::Sdp> mSdp;
    std::vector<std::pair<size_t, std::string>> mErrors;
  };

  static UniquePtr<Results> Parse(const std::string& aText);
};

}  // namespace mozilla

#endif
