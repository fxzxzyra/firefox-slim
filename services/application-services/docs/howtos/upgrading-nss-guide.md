# NSS integration

Retained application services use the NSS version selected by the Firefox Slim
build. They do not download or build a separate application-services copy.

Update NSS through the browser's [NSS source tree](../../../../security/nss/)
and [build integration](../../../../security/moz.build). Preserve the NSS
sources and Mozilla patches supplied by the corresponding Firefox revision.
Review an upstream NSS update together with the browser's security consumers.

The Rust wrapper delegates configured browser builds to
[`mozbuild::link_nss`](../../../../build/rust/mozbuild/lib.rs). Its
[`nss_build_common` integration](../../components/support/rc_crypto/nss/nss_build_common/src/lib.rs)
also accepts an explicit `NSS_DIR` for a prepared standalone installation with
`lib` and `include` directories. `NSS_STATIC` selects static linking;
`NSS_USE_FOLDED_LIBS` describes a dynamic installation with folded libraries.
These variables do not download dependencies.

When updating NSS, review the retained wrapper's declarations and standalone
library list against that version, then test the affected components and their
Gecko consumers using the [Rust testing guide](testing-a-rust-component.md).
