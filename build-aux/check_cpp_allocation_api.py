#!/usr/bin/env python3
# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL was not distributed with this
# file, You can obtain one at http://mozilla.org/MPL/2.0/.

"""Catch retired MFBT MakeUnique calls before the native build.

This is a source spelling guard, not C++ name resolution. SpiderMonkey's
separate js::MakeUnique API and independently vendored trees are excluded.
"""

import argparse
import os
from pathlib import Path
import re

ROOTS = (
    "accessible", "browser", "docshell", "dom", "editor", "extensions",
    "gfx", "hal", "image", "intl", "ipc", "layout", "mozglue", "netwerk",
    "parser", "security", "services", "storage", "toolkit", "tools",
    "uriloader", "view", "widget", "xpcom", "xpfe",
)
SUFFIXES = {".c", ".cc", ".cpp", ".cxx", ".h", ".hpp", ".mm"}
MASK = re.compile(
    r'R"(?P<delimiter>[^ ()\\\n]{0,16})\([\s\S]*?\)(?P=delimiter)"'
    r'|/\*[\s\S]*?\*/|//[^\n]*|"(?:\\[\s\S]|[^"\\])*"'
    r"|'(?:\\.|[^'\\\n]){1,4}'"
)
CALL = re.compile(r"(?<![\w.>])(?P<qualifier>(?:\w+\s*::\s*)*)MakeUnique\s*<")


def unsupported_calls(source):
    code = MASK.sub(
        lambda match: "".join("\n" if c == "\n" else " " for c in match[0]),
        source,
    )
    return [
        code.count("\n", 0, match.start()) + 1
        for match in CALL.finditer(code)
        if re.sub(r"\s", "", match["qualifier"]) in {"", "mozilla::"}
    ]


def check(root):
    provider = (root / "mfbt/UniquePtr.h").read_text()
    if not re.search(r"using\s+UniquePtr\s*=\s*std::unique_ptr", provider):
        raise RuntimeError("MFBT UniquePtr changed; review the allocation API guard")
    failures = []
    count = 0
    for directory in ROOTS:
        for parent, directories, files in os.walk(root / directory):
            directories[:] = [
                name for name in directories
                if name not in {".git", "node_modules", "third_party", "vendor"}
            ]
            for name in files:
                path = Path(parent) / name
                if path.suffix not in SUFFIXES:
                    continue
                count += 1
                for line in unsupported_calls(path.read_text(errors="replace")):
                    failures.append((path.relative_to(root), line))
    if count == 0:
        raise RuntimeError("No native source files found; refusing an empty check")
    for path, line in failures:
        print(f"{path}:{line}: retired MFBT MakeUnique call; use std::make_unique")
    if failures:
        return 1
    print(f"PASS allocation API spelling guard: {count} source files; no C++ compilation")
    return 0


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--root", type=Path, default=Path(__file__).resolve().parent.parent)
    raise SystemExit(check(parser.parse_args().root))
