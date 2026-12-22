# Integrating upstream changes

Application-service components are maintained directly in the Firefox Slim
source tree. The [provenance notes](../../README.md) identify the imported
upstream revision. Review upstream commits against the retained components and
apply the relevant changes at their current locations.

Keep the root [Cargo workspace](../../../../Cargo.toml),
[lockfile](../../../../Cargo.lock), UniFFI bindings, Gecko adapters and consumers
consistent with the resulting source. Include the component tests and browser
integration tests for the changed behavior. Use the
[testing guide](testing-a-rust-component.md) for the retained test entry points.

A new component should have a retained browser consumer and a clear ownership
boundary. Independent foundational dependencies use the sources and Mozilla
patches supplied by Firefox; their update process remains separate from changes
to application-service product components.

This tree does not import an entire SDK release or publish Android/iOS packages.
