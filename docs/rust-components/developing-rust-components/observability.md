# Rust component errors

Use `error_support::GetErrorHandling` to convert internal errors into errors that callers can handle.
The `handle_error` macro applies this conversion at the public API boundary.
For example, `services/application-services/components/search/src/error.rs` maps internal errors to `SearchApiError`.

## Inspecting reports

The error reporter emits errors on `app-services-error-reporter::error` and informational breadcrumbs on
`app-services-error-reporter::breadcrumb`. Both share the same target prefix.
Set the [logging preference](logging.md) to `error,app-services-error-reporter:info` to see breadcrumbs alongside errors in the browser console.
Keep sensitive data out of both messages and breadcrumbs.
