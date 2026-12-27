#!/usr/bin/env python

# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL was not distributed with this
# file, You can obtain one at http://mozilla.org/MPL/2.0/.

# Convert NSS .def files to Linux linker version scripts using the annotations
# documented in the source files.


def main(output, input):
    with open(input, encoding="utf-8") as f:
        for line in f:
            line = line.rstrip()
            if ";-" in line:
                continue
            # Remove the string ' DATA '.
            line = line.replace(" DATA ", "")
            # Remove the string ';+'
            line = line.replace(";+", "")
            # Remove the string ';;'
            line = line.replace(";;", "")
            # Remove everything after the first semicolon.
            i = line.find(";")
            if i != -1:
                line = line[: i + 1]
            output.write(line)
            output.write("\n")
