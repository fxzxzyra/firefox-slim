# Dependency management

Retained application services share the Firefox Slim root
[Cargo workspace](../../../Cargo.toml) and [lockfile](../../../Cargo.lock).
External Rust crates are vendored under [third_party/rust](../../../third_party/rust/)
through the browser's existing Rust dependency tooling.

Prefer dependencies already used by retained browser components. Review the
transitive dependencies, runtime cost and license of a new dependency before
adding it to the root workspace. Keep the lockfile and generated bindings aligned
with the final dependency graph.

Independent foundational libraries retain the sources and Mozilla patches
supplied by Firefox. Remove a whole library when it has no retained consumers;
do not split its internal code merely to remove an unused platform or feature.
Application-service components maintained in this directory are product code.

Use runtime libraries where the browser supports them and the runtime version
meets the required API. The [build configuration](../../../build-aux/mozconfig)
selects those integrations. NSS uses the [browser's build](howtos/upgrading-nss-guide.md).
There is no separate Android/iOS SDK dependency or release process in this tree.
