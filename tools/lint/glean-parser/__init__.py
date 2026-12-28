# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL was not distributed with this
# file, You can obtain one at http://mozilla.org/MPL/2.0/.

import io
import re
import sys
import textwrap
from contextlib import redirect_stderr, redirect_stdout
from pathlib import Path

from mozlint import result
from mozlint.pathutils import expand_exclusions

TOPSRCDIR = Path(__file__).parent.parent.parent.parent
sys.path.insert(
    0, str(TOPSRCDIR / "toolkit/components/glean/build_scripts/glean_parser_ext")
)
sys.path.insert(0, str(TOPSRCDIR / "toolkit/components/glean"))

from metrics_index import tags_yamls
from run_glean_parser import ParserError, get_parser_options, parse_with_options

METRIC_NAME_PATTERN = re.compile(r"\.([^:]+):")
VALIDATION_ERROR_SEPARATOR = re.compile(r"^={78}$", re.MULTILINE)
VALIDATION_ERROR_HEADER = re.compile(
    r"^(?P<path>.+?\.yaml)(?::(?P<lineno>\d+))?:\s*(?P<header>.*)$"
)


def lint(paths, config, fix=None, **lintargs):
    """Lint Glean metrics.yaml and pings.yaml files using glean_parser's linter."""
    metrics = []
    pings = []
    for path in expand_exclusions(paths, config, lintargs["root"]):
        file_path = Path(path)
        if file_path.name.endswith("metrics.yaml"):
            metrics.append(file_path)
        elif file_path.name.endswith("pings.yaml"):
            pings.append(file_path)

    files = metrics + pings
    if not files:
        return {"results": [], "fixed": 0}

    tags = [TOPSRCDIR / tag for tag in tags_yamls] if metrics else []
    # This only impacts "EXPIRED" rules which we're ignoring anyway
    options = get_parser_options("1.0", False)
    results = []
    error_stream = io.StringIO()
    with redirect_stdout(io.StringIO()), redirect_stderr(error_stream):
        try:
            parse_with_options(metrics + tags + pings, options, file=error_stream)
        except ParserError:
            for line in error_stream.getvalue().splitlines():
                stripped_line = line.strip()

                if not stripped_line.startswith(("WARNING:", "ERROR:")):
                    continue

                message = stripped_line.removeprefix("WARNING: ").removeprefix("ERROR: ")
                match = METRIC_NAME_PATTERN.search(message)
                if match:
                    metric_name = match.group(1).split(".")[-1]
                    lineno, file_path = find_yaml_line(f"  {metric_name}:", files)
                else:
                    lineno, file_path = None, files[0]

                if file_path:
                    results.append(
                        result.from_config(
                            config,
                            path=str(file_path),
                            message=message,
                            level="error",
                            lineno=lineno,
                        )
                    )

            results.extend(validation_errors(config, error_stream.getvalue(), files))

    return {"results": results, "fixed": 0}


def validation_errors(config, output, files):
    """Turn the schema validation errors glean_parser reports, which are
    separated by lines of "=", into lint results."""
    resolved = {f.resolve(): f for f in files}
    for block in VALIDATION_ERROR_SEPARATOR.split(output):
        header, _, details = block.strip("\n").partition("\n")
        match = VALIDATION_ERROR_HEADER.match(header)
        if not match:
            continue
        details = textwrap.dedent(details).strip()
        # Drop the copy of the offending YAML node that precedes the error.
        if details.startswith("```"):
            details = details.split("```", 2)[-1].strip()
        message = "\n".join(part for part in (match["header"], details) if part)
        path = Path(match["path"])
        lineno = int(match["lineno"]) if match["lineno"] else None
        if path not in resolved:
            # Files that aren't linted directly, like tags.yaml, are reported
            # on the first linted file, like the glinter nits.
            location = path.relative_to(TOPSRCDIR.resolve()).as_posix()
            if lineno:
                location += f":{lineno}"
            message = f"{location}: {message}"
            path, lineno = files[0].resolve(), None
        yield result.from_config(
            config,
            path=str(resolved[path]),
            message=message,
            level="error",
            lineno=lineno,
        )


def find_yaml_line(search_pattern, files):
    """Find a pattern in a group of files and return (line_number, file_path)."""
    if not search_pattern:
        return None, None

    for file_path in files:
        for i, line in enumerate(file_path.read_text(encoding="utf-8").splitlines(), 1):
            if search_pattern in line:
                return i, file_path

    return None, None
