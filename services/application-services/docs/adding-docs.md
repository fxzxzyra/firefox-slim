# Maintaining documentation

These documents describe the application-service components retained in Firefox
Slim. Keep instructions aligned with the root workspace, configured browser
build and [component tests](howtos/testing-a-rust-component.md).

Add relevant pages to [SUMMARY.md](SUMMARY.md) and keep local links valid when
moving or removing a component. Update API examples and generated binding
instructions with their consumers. Historical architectural decisions should
clearly retain their original context.

The browser documentation tooling is available through `./mach doc` from the
repository root. This directory does not publish a separate SDK documentation
site or copy standalone Cargo documentation into the source tree.
