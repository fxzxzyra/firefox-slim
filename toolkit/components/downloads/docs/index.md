# Downloads

## Origin metadata

{searchfox}`DownloadIntegration.downloadDone() <toolkit/components/downloads/DownloadIntegration.sys.mjs>`
passes the original source URL, target file and private browsing flag to
{searchfox}`DownloadPlatform.cpp <toolkit/components/downloads/DownloadPlatform.cpp>`.
This includes downloads created by *Save Page As* and *Save Link As*.

For non-private downloads, Firefox uses GIO to set the file's
`metadata::download-uri` attribute. On systems with a writable metadata
backend, inspect it with `gio info -a metadata::download-uri FILE`.
If `browser.download.manager.addToRecentDocs` is enabled, Firefox also adds
the file to GTK's recent documents.

Private downloads skip both operations.
