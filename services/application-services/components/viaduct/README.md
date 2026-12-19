# Viaduct

Viaduct lets application-services components make HTTP requests through the
application's network stack. Firefox Slim uses the `viaduct-necko` backend to
send those requests through Necko.

The backend implements the `Backend` interface. Requests must use HTTPS or a
loopback address.
