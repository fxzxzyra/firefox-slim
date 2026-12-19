/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

#ifndef FFmpegFFTFuncs_h_
#define FFmpegFFTFuncs_h_

#include "ffvpx/tx.h"

struct FFmpegFFTFuncs {
  decltype(av_tx_init)* init;
  decltype(av_tx_uninit)* uninit;
};

#endif  // FFmpegFFTFuncs_h_
