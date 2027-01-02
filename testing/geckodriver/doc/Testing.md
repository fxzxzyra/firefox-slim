# Testing geckodriver

We verify and test geckodriver in a couple of different ways.
Since it is an implementation of the WebDriver web standard, we share
a set of conformance tests with other browser vendors through the
[Web Platform Tests] (WPT) initiative.  This lets us ensure web
compatibility between _different_ WebDriver implementations for
different browsers.

For a build that includes geckodriver, run its Rust unit tests and
the webdriver crate's tests from the source root.

```sh
./mach rusttests geckodriver webdriver
```

If Mach reports an unknown crate, check whether the build includes
`testing/geckodriver`. ThreadSanitizer and fuzzing interface builds
exclude this directory. See [Testing Rust code](/testing-rust-code/index.md)
for details on package selection.

To test just the geckodriver crate directly with Cargo, run
`cargo test --manifest-path testing/geckodriver/Cargo.toml` from the source root.

To also run registered Rust tests as part of `make check`, add
`ac_add_options --enable-rust-tests` to your [mozconfig].

To run the more extensive WPT tests you can use mach, but first
make sure you have built Firefox:

```shell
% ./mach build
% ./mach wpt testing/web-platform/tests/webdriver
```

As these are functional integration tests and pop up Firefox windows
sporadically, a helpful tip is to suppress the window whilst you
are running them by using Firefox’ [headless mode]:

```shell
% ./mach wpt --headless testing/web-platform/tests/webdriver
```

The `--headless` flag sets the `MOZ_HEADLESS` environment variable.
Use `MOZ_HEADLESS_WIDTH` and `MOZ_HEADLESS_HEIGHT` to set the dimensions
of the virtual display.

As you get in to development of geckodriver and Marionette you will
increasingly grow to understand our love for [trace-level logs].
They provide us with the input—the HTTP requests—from the client
(in WPT’s case from the tests’ use of a custom WebDriver client),
the translation geckodriver makes to the [Marionette protocol],
the log output from Marionette, its responses back to geckodriver,
and finally the output—or the HTTP response—back to the client.

The [trace-level logs] can be surfaced by passing on the `-vv`
flag to geckodriver through WPT:

```shell
% ./mach wpt --webdriver-arg=-vv testing/web-platform/tests/webdriver
```

[Web Platform Tests]: http://web-platform-tests.org/
[headless mode]: https://developer.mozilla.org/en-US/Firefox/Headless_mode
[mozconfig]: /setup/configuring_build_options.md
[trace-level logs]: TraceLogs.md
[Marionette protocol]: /remote/marionette/Protocol.md
