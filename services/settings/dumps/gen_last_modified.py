#!/usr/bin/env python3
# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL was not distributed with this
# file, You can obtain one at http://mozilla.org/MPL/2.0/.

import json
import os


def get_last_modified(full_path_to_remote_settings_dump_file):
    """Read the collection timestamp, independent of record order or count."""
    with open(full_path_to_remote_settings_dump_file, "r", encoding="utf-8") as f:
        changeset = json.load(f)

    records = changeset["data"]
    assert isinstance(records, list)
    last_modified = changeset.get("timestamp")
    assert isinstance(
        last_modified, int
    ), f"{full_path_to_remote_settings_dump_file} is missing the timestamp. See Bug 1725660"

    return last_modified


def main(output, *paths):
    """Index the collection timestamps of the packaged dumps."""
    timestamps = {}
    for path in paths:
        folder, filename = os.path.split(path)
        bucket = os.path.basename(folder)
        collection, _ = os.path.splitext(filename)
        timestamps[f"{bucket}/{collection}"] = get_last_modified(path)

    json.dump(timestamps, output, sort_keys=True)
