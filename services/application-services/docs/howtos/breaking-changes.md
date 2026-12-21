# API changes in retained components

The retained Rust components and their Gecko consumers are maintained in the
same Firefox Slim source tree. Update the implementation, generated bindings,
callers and relevant tests together when an API changes.

Changes to persisted data must preserve valuable user data through migrations.
Treat inexpensive generated caches separately from bookmarks, history and user
configuration.

Integrate reviewed upstream commits into the retained components directly.
Follow the [building guide](../building.md) and
[testing guide](testing-a-rust-component.md) for local integration.
