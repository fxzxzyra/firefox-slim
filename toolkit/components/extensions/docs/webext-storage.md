# How webext storage works

This document describes the implementation of the `storage.sync` part of the
[WebExtensions Storage APIs](https://developer.mozilla.org/docs/Mozilla/Add-ons/WebExtensions/API/storage).
The JavaScript implementation lives in
{searchfox}`ExtensionStorageSync.sys.mjs <toolkit/components/extensions/ExtensionStorageSync.sys.mjs>`,
which owns database initialization and shutdown.

The Rust implementation is maintained in `services/application-services/components/webext-storage`,
with reviewed changes integrated from [application-services upstream](https://github.com/mozilla/application-services/tree/main/components/webext-storage).
It stores data locally in the profile, isolated by extension ID, and enforces the
`storage.sync` API's quotas. The API name remains unchanged for extension compatibility;
Firefox account synchronization and the former Kinto backend are absent.
UniFFI generates the JS bindings; see {doc}`the UniFFI documentation </rust-components/developing-rust-components/uniffi>`.

To set the scene, let's look at the parts exposed to WebExtensions first; there are lots of
moving part there too.

## WebExtension API

The WebExtension API is owned by the addons team. The implementation of this API is quite complex
as it involves multiple processes, but for the sake of this document, we can consider the entry-point
into the WebExtension Storage API as being {searchfox}`parent/ext-storage.js <toolkit/components/extensions/parent/ext-storage.js>`.

## Overview of the API

At a high level, this API is quite simple - there are methods to "get/set/remove" extension
storage data. Note that the "external" API exposed to the addon has subtly changed the parameters
for this "internal" API, so there's an extension ID parameter and the JSON data has already been
converted to a string.
The semantics of the API are beyond this doc but are
[documented on MDN](https://developer.mozilla.org/docs/Mozilla/Add-ons/WebExtensions/API/storage/sync).

The extension API returns promises. `ExtensionStorageSync` forwards operations
through the generated UniFFI bindings and converts returned changes into
`storage.onChanged` notifications, preserving extension isolation and quota errors.
