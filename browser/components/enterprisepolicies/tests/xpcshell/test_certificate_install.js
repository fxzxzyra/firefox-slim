/* Any copyright is dedicated to the Public Domain.
 * http://creativecommons.org/publicdomain/zero/1.0/ */

"use strict";

const { TestUtils } = ChromeUtils.importESModule(
  "resource://testing-common/TestUtils.sys.mjs"
);

const { pemToBase64 } = ChromeUtils.importESModule(
  "resource://gre/modules/PoliciesHelpers.sys.mjs"
);

add_task(async function test_certificate_install_configuration_roots() {
  do_get_profile();
  const certDB = Cc["@mozilla.org/security/x509certdb;1"].getService(
    Ci.nsIX509CertDB
  );
  const fixture = do_get_file(
    "../../../../../security/manager/ssl/tests/unit/test_cert_trust/ca.pem"
  );
  const { dbKey } = certDB.constructX509FromBase64(
    pemToBase64(await IOUtils.readUTF8(fixture.path))
  );
  function isTrusted() {
    const cert = certDB.findCertByDBKey(dbKey);
    return (
      cert &&
      certDB.isCertTrusted(
        cert,
        Ci.nsIX509Cert.CA_CERT,
        Ci.nsIX509CertDB.TRUSTED_SSL
      )
    );
  }
  Assert.ok(!isTrusted(), "The fixture CA starts untrusted");
  const roots = new Map();
  const originalRoots = new Map();
  const keys = ["XREAppDist", "UAppCfg", "SysConfD"];

  for (const key of keys) {
    originalRoots.set(
      key,
      Services.dirsvc.has(key) ? Services.dirsvc.get(key, Ci.nsIFile) : null
    );
    const root = FileTestUtils.getTempFile(`policy-certificates-${key}`);
    await IOUtils.makeDirectory(PathUtils.join(root.path, "certificates"), {
      createAncestors: true,
    });
    roots.set(key, root);
  }

  try {
    for (const [key, root] of roots) {
      if (originalRoots.get(key)) {
        Services.dirsvc.undefine(key);
      }
      Services.dirsvc.set(key, root);
    }

    const cases = [];
    for (const [key, root] of roots) {
      const name = `certificate-${key}.pem`;
      await IOUtils.copy(
        fixture.path,
        PathUtils.join(root.path, "certificates", name)
      );
      cases.push({ name, label: key });
    }
    cases.push({ name: fixture.path, label: "absolute path" });

    for (const { name, label } of cases) {
      await setupPolicyEngineWithJson({
        policies: { Certificates: { Install: [name] } },
      });
      await TestUtils.waitForCondition(
        isTrusted,
        `Certificate imported from ${label}`
      );
      // Reset trust between imports without deleting and reusing an NSS handle.
      certDB.setCertTrustFromString(certDB.findCertByDBKey(dbKey), ",,");
      Assert.ok(!isTrusted(), `Trust reset after ${label}`);
    }

    await setupPolicyEngineWithJson({
      policies: {
        Certificates: {
          Install: ["missing-policy-certificate.pem", fixture.path],
        },
      },
    });
    await TestUtils.waitForCondition(
      isTrusted,
      "A missing file does not prevent a later valid certificate from importing"
    );
  } finally {
    try {
      if (isTrusted()) {
        certDB.deleteCertificate(certDB.findCertByDBKey(dbKey));
      }
    } finally {
      for (const [key, root] of originalRoots) {
        Services.dirsvc.undefine(key);
        if (root) {
          Services.dirsvc.set(key, root);
        }
      }
      await setupPolicyEngineWithJson({ policies: {} });
    }
  }
});
