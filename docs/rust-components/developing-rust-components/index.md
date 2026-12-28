# Developing Rust components

Firefox uses [UniFFI](https://mozilla.github.io/uniffi-rs/) to expose Rust APIs to privileged JavaScript.
For a small example, follow [FilterAdult](../api/js/filter_adult.md) from its generated bindings to `browser/modules/FilterAdult.sys.mjs`.

Keep blocking work off the main thread and release resources before profile shutdown.

```{toctree}
:titlesonly:
:maxdepth: 1

example-component
uniffi
logging
observability
threading
other-desktop-specific-concerns
```
