# Application Services Rust Components

This directory documents the application-service components retained in Firefox
Slim. Their source is maintained directly in the browser tree, as described in
the [component provenance and maintenance notes](../README.md).

Retained components include [container identities](../components/fxcontainers/),
[adult-domain filtering](../components/filter_adult/),
[Remote Settings](../components/remote_settings/),
[search configuration](../components/search/),
[HTTP integration](../components/viaduct/) and
[extension storage](../components/webext-storage/), together with their shared
support crates. They use the root Cargo workspace and Gecko integration.

Start with the [build guide](building.md) and
[component testing guide](howtos/testing-a-rust-component.md).
The [documentation index](SUMMARY.md) also includes historical architectural
notes, whose original platforms and components may no longer be retained.

## License

The Application Services Source Code is subject to the terms of the Mozilla
Public License v2.0. You can obtain a copy at <https://mozilla.org/MPL/2.0/>.
