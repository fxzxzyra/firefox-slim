#!/usr/bin/env python3
#
# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL was not distributed with this
# file, You can obtain one at http://mozilla.org/MPL/2.0/.

# This script processes a `refcount' log, and finds out if any object leaked.
# It simply goes through the log, finds `AddRef' or `Ctor' lines, and then
# sees if they `Release' or `Dtor'. If not, it reports them as leaks.
# Please see README file in the same directory.

import argparse
import sys
from collections import Counter


def process_log(log_lines):
    """Report objects still live at the end of a refcount or allocation log."""
    live = {}
    class_count = Counter()

    for line in log_lines:
        if not line.startswith("<"):
            continue

        fields = line.split(maxsplit=5)
        if len(fields) < 5:
            continue
        class_name, obj, _, operation, count = fields[:5]

        if (operation == "AddRef" and count == "1") or operation == "Ctor":
            class_count[class_name] += 1
            live[obj] = (class_count[class_name], class_name)
        elif (operation == "Release" and count == "0") or operation == "Dtor":
            if live.pop(obj, None) is None:
                print("An object was released that wasn't allocated!")
                print(obj, "@", class_name)

    for obj, (count, name) in sorted(live.items(), key=lambda item: item[1][0]):
        print(f"{obj} ({count}) @ {name}")


def main():
    parser = argparse.ArgumentParser(description=process_log.__doc__)
    parser.add_argument(
        "log_file", nargs="?", help="Read from this file instead of stdin"
    )
    args = parser.parse_args()
    if args.log_file:
        with open(args.log_file) as log_file:
            process_log(log_file)
    else:
        process_log(sys.stdin)


if __name__ == "__main__":
    main()
