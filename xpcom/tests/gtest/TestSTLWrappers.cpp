#include <algorithm>
#ifndef mozilla_algorithm_h
#  error "failed to wrap <algorithm>"
#endif

#include <vector>
#ifndef mozilla_vector_h
#  error "failed to wrap <vector>"
#endif

#include "gtest/gtest.h"
#include "mozilla/gtest/MozHelpers.h"

// Just to check that <algorithm> symbol are indeed included.
[[maybe_unused]] constexpr auto algorithm_usage = std::max(1, 2);

static void ShouldAbort() {
  ZERO_GDB_SLEEP();

  mozilla::gtest::DisableCrashReporter();

  std::vector<int> v;
  (void)v.at(1);
}

TEST(STLWrapper, ShouldAbortDeathTest)
{
  ASSERT_DEATH_IF_SUPPORTED(ShouldAbort(), "");
}
