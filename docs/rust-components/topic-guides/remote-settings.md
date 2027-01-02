# Remote Settings Client

Use the [Remote Settings bindings](../api/js/remote_settings.md) to read a collection from an existing Rust `RemoteSettingsService`.
The service supplies the storage directory and server configuration.
Network requests use [Viaduct](viaduct.md).

## Read local records

`makeClient()` and `getRecords()` both return promises.
This example uses the caller's defaults when no records are available and respects an explicitly empty collection.

```js
async function readCollection(service, collectionName, defaults) {
  const client = await service.makeClient(collectionName);
  const records = await client.getRecords();
  return records ?? defaults;
}
```

By default, `getRecords()` reads local data without contacting the server.
For collections with a packaged snapshot, the client can replace older cached data with that snapshot.
The [Rust API](https://github.com/fxzxzyra/firefox-slim/blob/main/services/application-services/components/remote_settings/src/lib.rs) reports read errors internally and returns the same value as a missing collection, which JavaScript receives as `null`.

## Sync and download attachments

Use `await client.getRecords(true)` to allow a network sync when local data is missing.
The [client](https://github.com/fxzxzyra/firefox-slim/blob/main/services/application-services/components/remote_settings/src/client.rs) treats a cached empty list as valid data, so this call will leave it empty.

To request a refresh even when data is cached, use `await client.sync()` and then read the records again.
Use `await service.sync()` to refresh the service's active collections together.
Fetch an attachment separately with `await client.getAttachment(record)` if the record has one.
Handle rejected sync and attachment promises at the call site so a failed download can leave existing local data in use.
