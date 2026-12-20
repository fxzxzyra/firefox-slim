# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL was not distributed with this
# file, You can obtain one at http://mozilla.org/MPL/2.0/.

import json
import os
import tempfile
import unittest

from mozunit import main

from mozbuild.vendor.sbom_npm import npm_purl, upgrade_manifest_purls


class TestHelpers(unittest.TestCase):
    def test_npm_purl(self):
        self.assertEqual(
            npm_purl("@babel/runtime", "7.29.6"),
            ("npm", "@babel", "runtime", "7.29.6", {}),
        )


class TestUpgradeManifestPurls(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.topsrcdir = self.tmp.name

    def upgrade(self, package_json, version, declared=None, release=None):
        if package_json is not None:
            path = os.path.join(self.topsrcdir, "js")
            os.makedirs(path, exist_ok=True)
            with open(os.path.join(path, "package.json"), "w") as f:
                json.dump(package_json, f)
        properties = {"moz:npm.name": declared, "moz:origin.release": release}
        record = {
            "bom_ref": "js",
            "version": version,
            "purl": ("github", "upstream", "js", version, {}),
            "properties": {k: v for k, v in properties.items() if v},
        }
        return upgrade_manifest_purls([record], self.topsrcdir), record

    def test_vendored_version_wins_over_a_revision(self):
        count, record = self.upgrade(
            {"name": "@quartzy/suggestions", "version": "0.1.1"},
            "abc123",
            declared="@quartzy/suggestions",
        )
        self.assertEqual(count, 1)
        self.assertEqual(
            record["purl"], ("npm", "@quartzy", "suggestions", "0.1.1", {})
        )
        self.assertEqual(record["version"], "abc123")
        self.assertEqual(record["properties"]["moz:npm.version"], "0.1.1")

    def test_release_supplies_the_version_without_a_package_json(self):
        count, record = self.upgrade(None, "abc123", declared="t", release="2.16.1")
        self.assertEqual(count, 1)
        self.assertEqual(record["purl"], ("npm", None, "t", "2.16.1", {}))

    def test_not_upgraded(self):
        self.assertEqual(self.upgrade(None, None, declared="t")[0], 0)
        # An undeclared package.json is never trusted for an identity.
        self.assertEqual(self.upgrade({"name": "x", "version": "1"}, "1")[0], 0)
        count, record = self.upgrade(
            {"name": "other", "version": "1"}, "1", declared="x"
        )
        self.assertEqual(count, 0)
        self.assertEqual(record["purl"][0], "github")
        self.assertEqual(record["properties"]["moz:npm.name-mismatch"], "other")


if __name__ == "__main__":
    main()
