# flake8: noqa
# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL was not distributed with this file,
# You can obtain one at http://mozilla.org/MPL/2.0/.

"""Find a debugger and prepare its command line.

Use ``prepend_debugger_args`` to apply the same debugger selection and
argument handling as mach. It returns ``None`` if no debugger is available.

::

    import mozdebug

    args = mozdebug.prepend_debugger_args(["firefox"], "gdb", "-ex 'show args'")
    if args:
        run_process(args)
"""

from .mozdebug import *
