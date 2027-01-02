# Running NSPR tests

After {doc}`building NSPR <nspr_build_instructions>`, run the test driver
from the standalone build directory:

```sh
make -C pr/tests runtests
```

(how-to-determine-if-the-test-suite-passed)=

## How to determine if the test suite passed

If all the tests reported **Passed** as the results, the test suite
passed.

What if some of the tests crashed or reported **FAILED** as the results?
It doesn't necessarily mean the test suite failed because some of the
test programs are known to fail. Until the test failures are fixed, you
should run NSPR tests against **a known good version of NSPR on the same
platform**, and save the test results as the benchmark. Then you can
detect regressions of the new version by comparing its test results with
the benchmark.

(known-issues)=

## Known issues

Other issues with the NSPR test suite are:

1. Some of the test programs test the accuracy of the timeout of NSPR
   functions. Since none of our operating systems is a real-time OS,
   such test programs may fail when the test machine is heavily loaded.
2. Some tests, such as `pipepong` and `sockpong`, should not be run
   directly. They will be invoked by their companion test programs
   (e.g., `pipeping` and `sockping`). This is not an issue if you
   run `runtests.sh` because `runtests.sh` knows not to run such
   test programs directly.
