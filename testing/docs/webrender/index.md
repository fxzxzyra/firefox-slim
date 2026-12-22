# WebRender Tests

The WebRender class of tests are used to test the WebRender module
(lives in gfx/wr) in a standalone way, without being pulled into Gecko.
WebRender is written entirely in Rust code, and has its own test suites.

If you are having trouble with these test suites, please contact the
Graphics team (#gfx on Matrix/Element or Slack) and they will be able to
point you in the right direction. Bugs against these test suites should
be filed in the [Core :: Graphics: WebRender](https://bugzilla.mozilla.org/enter_bug.cgi?product=Core&component=Graphics%3A%20WebRender) component.

## WebRender

The WebRender suite has debug and release `WR(wrench)` test jobs on Linux. Generally
these test jobs are only run if code inside the `gfx/wr` subtree are
touched, although they may also run if upstream files they depend on
(e.g. docker images) are modified.

### WR(wrench)

The test jobs run these checks:

- build the different webrender crates with different features
  enabled/disabled to make sure they build without errors
- run `cargo test` to run the built-in rust tests
- run the reftests to ensure that the rendering produced by WebRender
  matches the expectations
- run the rawtests (scenarios hand-written in Rust code) to ensure the
  behaviour exhibited by WebRender is correct

#### Running locally (Linux)

The test scripts can be found in the `gfx/wr/ci-scripts/` folder and
can be run directly from the `gfx/wr` folder if you have the
prerequisite tools (compilers, libraries, etc.) installed. If you build
Firefox Slim you should already have these tools.

```shell
cd gfx/wr
ci-scripts/linux-debug-tests.sh
```

Note that when running these tests locally, you might get small
antialiasing differences in the reftests, depending on your local
freetype library. This may cause a few tests from the `reftests/text`
folder to fail. Usually as long as they fail the same before/after your
patch it shouldn't be a problem, but doing a try push will confirm that.

#### Running on tryserver

To run on tryserver, use `./mach try fuzzy` and select the appropriate
`webrender-linux64-(release|debug)` job.
