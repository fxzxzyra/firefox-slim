/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

#include "gtest/gtest.h"
#include "mozilla/FFTBlock.h"

using mozilla::FFTBlock;

TEST(FFTBlock, RoundTripAfterResize)
{
  FFTBlock::MainThreadInit();
  FFTBlock block(64);

  for (uint32_t size : {64, 256, 64}) {
    SCOPED_TRACE(size);
    block.SetFFTSize(size);
    AlignedTArray<float> input;
    AlignedTArray<float> output;
    input.SetLength(size);
    output.SetLength(size);
    float sum = 0.0f;
    for (uint32_t i = 0; i < size; ++i) {
      input[i] = (static_cast<int32_t>((i * 17) % 31) - 15) / 16.0f;
      sum += input[i];
    }

    block.PerformFFT(input.Elements());
    ASSERT_NEAR(block.RealData(0), sum, 1e-5);
    block.GetInverse(output.Elements());
    for (uint32_t i = 0; i < size; ++i) {
      ASSERT_NEAR(output[i] / size, input[i], 1e-5) << "sample " << i;
    }
  }
}
