#!/bin/sh
set -eu
export PATH="$PATH:/usr/sbin"
export MOZ_DBUSMOCK="$(pwd)/build-aux/dbusmock"
# Keep chmod-based tests meaningful when Flatpak Builder runs as root.
if [ "$(id -u)" -eq 0 ]; then
  exec capsh --drop=cap_dac_override,cap_dac_read_search -- -c 'exec "$@"' -- "$@"
fi
exec "$@"
