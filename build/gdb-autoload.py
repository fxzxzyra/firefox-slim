# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL was not distributed with this
# file, You can obtain one at http://mozilla.org/MPL/2.0/.

"""Load the shared debugger setup for the JS shell and libxul."""

import shlex
from pathlib import Path

import gdb

# GDB follows symlinks to the binary in its build directory. Artifact
# builds and installed copies in dist/bin use the shorter path.
bindir = Path(__file__).absolute().parent
for objdir in (bindir.parent.parent, bindir.parent.parent.parent):
    if (objdir / "build" / ".gdbinit.loader").is_file():
        gdb.execute(f"directory {shlex.quote(str(objdir))}")
        gdb.execute("source -s build/.gdbinit.loader")
        break
else:
    gdb.write("Warning: Gecko objdir not found\n")
