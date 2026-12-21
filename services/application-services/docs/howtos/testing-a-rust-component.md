# Testing retained Rust components

Run tests from the Firefox Slim repository root with the configured browser
build. Use `./mach rusttests --help` for Rust test selection and
`./mach test <test-path>` for the affected browser or component tests.

Keep coverage for the component behavior and its Gecko consumers together.
Changes to UniFFI APIs need matching Rust, generated binding and caller updates.
Exercise meaningful success, failure and lifecycle boundaries; avoid assertions
on incidental wording or implementation details.

The [root workspace](../../../../Cargo.toml) identifies retained Rust test
packages. Existing tests in the browser and toolkit components cover their
integration with Firefox.

For Cargo-level checks in a prepared Rust environment, the retained launcher
supports `rust-tests`, `rust-min-version-tests`, `rust-clippy` and `rust-fmt`.
Run it from the repository root:

```sh
python3 services/application-services/automation/tests.py changes --base-branch origin/main
```

The `changes` mode selects workspace packages containing changed files and runs
their tests, clippy and formatting. It does not replace the configured Gecko
integration tests.
