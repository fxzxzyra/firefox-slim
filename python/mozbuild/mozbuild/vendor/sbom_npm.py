# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL was not distributed with this
# file, You can obtain one at http://mozilla.org/MPL/2.0/.

"""Map declared npm identities of vendored libraries onto SBOM records."""

import json
import os

import mozpack.path as mozpath

from mozbuild.vendor.sbom import clean_version


def npm_purl(name, version):
    namespace = None
    if name.startswith("@") and "/" in name:
        namespace, _, name = name.partition("/")
    return ("npm", namespace, name, version, {})


def read_package_json(directory):
    """Read a package.json, as (document, error). A missing file is not an error."""
    path = mozpath.join(directory, "package.json")
    if not os.path.exists(path):
        return {}, None
    try:
        with open(path, encoding="utf-8") as manifest:
            document = json.load(manifest)
    except (OSError, UnicodeDecodeError, ValueError) as error:
        return {}, str(error)
    if not isinstance(document, dict):
        return {}, f"{path} does not hold a JSON object"
    return document, None


def upgrade_manifest_purls(records, topsrcdir):
    """Give a moz.yaml record declaring `origin: npm-name` a pkg:npm purl.

    The registry name is declared, never derived: deriving it from a vendored
    package.json produces false identities (the puppeteer monorepo root, the
    Speedometer benchmark). The vendored package.json, where present, decides
    the version; a name there that disagrees with the declaration leaves the
    purl alone. Returns the number of records upgraded.
    """
    upgraded = 0
    for record in records:
        declared = record["properties"].get("moz:npm.name")
        if not declared:
            continue

        manifest, error = read_package_json(mozpath.join(topsrcdir, record["bom_ref"]))
        if error:
            record["properties"]["moz:npm.package-json-unreadable"] = error
            continue
        if manifest.get("name") and manifest["name"] != declared:
            record["properties"]["moz:npm.name-mismatch"] = manifest["name"]
            continue

        # A git revision is not a version any registry can resolve.
        version = manifest.get("version") or clean_version(
            record["properties"].get("moz:origin.release")
        )
        if not version:
            continue

        record["purl"] = npm_purl(declared, version)
        if version != record["version"]:
            record["properties"]["moz:npm.version"] = version
        upgraded += 1
    return upgraded
