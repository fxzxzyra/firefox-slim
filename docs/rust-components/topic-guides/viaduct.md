# Viaduct

Viaduct sends application-services HTTP requests through the browser network stack.
`libxul` initializes the `viaduct-necko` backend during startup, so consumers do not
need to register a backend. Requests must use HTTPS or a loopback address.

See the [component README](https://github.com/fxzxzyra/firefox-slim/blob/main/services/application-services/components/viaduct/README.md)
for the shared Rust interface.
