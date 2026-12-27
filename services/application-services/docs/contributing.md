# Contributing to retained Application Services

Work in the Firefox Slim source tree. The retained components and upstream
revision are described in the [maintenance notes](../README.md).

Use the [browser build guide](building.md) and
[component testing guide](howtos/testing-a-rust-component.md). Changes to an API
include its Rust implementation, Gecko bindings and callers, with tests for the
affected behavior and lifecycle.

Keep dependencies aligned with the [root workspace guidelines](dependency-management.md).
Application Services updates are integrated as reviewed upstream commits; follow
[the integration guide](howtos/integrating-upstream-changes.md).

Keep documentation and component examples aligned with the retained source.
The numbered [architectural decision records](adr/README.md) preserve their
original upstream context.

Original copyright and license notices remain in place. Participation follows
the [Mozilla Community Participation Guidelines](https://www.mozilla.org/en-US/about/governance/policies/participation/).
