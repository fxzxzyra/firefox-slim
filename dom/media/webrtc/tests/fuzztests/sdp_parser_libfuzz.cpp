/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this file,
 * You can obtain one at http://mozilla.org/MPL/2.0/. */

#include <string>

#include "FuzzingInterface.h"
#include "sdp/SdpParser.h"

using namespace mozilla;

int FuzzingInitSdpParser(int* argc, char*** argv) { return 0; }

static int RunSdpParserFuzzing(const uint8_t* data, size_t size) {
  std::string message(reinterpret_cast<const char*>(data), size);

  SdpParser::Parse(message);

  return 0;
}

MOZ_FUZZING_INTERFACE_RAW(FuzzingInitSdpParser, RunSdpParserFuzzing, SdpParser);
