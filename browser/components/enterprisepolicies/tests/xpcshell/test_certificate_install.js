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
  const certificate = certDB.constructX509FromBase64(
    pemToBase64(await IOUtils.readUTF8(fixture.path))
  );
  Assert.ok(
    !certDB.isCertTrusted(
      certificate,
      Ci.nsIX509Cert.CA_CERT,
      Ci.nsIX509CertDB.TRUSTED_SSL
    ),
    "The fixture CA is not trusted before the policy is applied"
  );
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
        () =>
          certDB.isCertTrusted(
            certificate,
            Ci.nsIX509Cert.CA_CERT,
            Ci.nsIX509CertDB.TRUSTED_SSL
          ),
        `Certificate imported from ${label}`
      );
      certDB.deleteCertificate(certificate);
    }

    await setupPolicyEngineWithJson({
      policies: {
        Certificates: {
          Install: ["missing-policy-certificate.pem", fixture.path],
        },
      },
    });
    await TestUtils.waitForCondition(
      () =>
        certDB.isCertTrusted(
          certificate,
          Ci.nsIX509Cert.CA_CERT,
          Ci.nsIX509CertDB.TRUSTED_SSL
        ),
      "A missing file does not prevent a later valid certificate from importing"
    );
  } finally {
    try {
      certDB.deleteCertificate(certificate);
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
