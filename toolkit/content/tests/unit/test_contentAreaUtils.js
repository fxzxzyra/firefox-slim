/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

function loadUtilsScript() {
  /* import-globals-from ../../contentAreaUtils.js */
  Services.scriptloader.loadSubScript(
    "chrome://global/content/contentAreaUtils.js"
  );
}

function test_urlSecurityCheck() {
  var nullPrincipal = Services.scriptSecurityManager.createNullPrincipal({});

  const HTTP_URI = "http://www.mozilla.org/";
  const CHROME_URI = "chrome://browser/content/browser.xhtml";
  const DISALLOW_INHERIT_PRINCIPAL =
    Ci.nsIScriptSecurityManager.DISALLOW_INHERIT_PRINCIPAL;

  try {
    urlSecurityCheck(
      makeURI(HTTP_URI),
      nullPrincipal,
      DISALLOW_INHERIT_PRINCIPAL
    );
  } catch (ex) {
    do_throw(
      "urlSecurityCheck should not throw when linking to a http uri with a null principal"
    );
  }

  // urlSecurityCheck also supports passing the url as a string
  try {
    urlSecurityCheck(HTTP_URI, nullPrincipal, DISALLOW_INHERIT_PRINCIPAL);
  } catch (ex) {
    do_throw(
      "urlSecurityCheck failed to handle the http URI as a string (uri spec)"
    );
  }

  let shouldThrow = true;
  try {
    urlSecurityCheck(CHROME_URI, nullPrincipal, DISALLOW_INHERIT_PRINCIPAL);
  } catch (ex) {
    shouldThrow = false;
  }
  if (shouldThrow) {
    do_throw(
      "urlSecurityCheck should throw when linking to a chrome uri with a null principal"
    );
  }
}

function test_uniqueFile() {
  const file = do_get_tempdir();
  file.append("archive.tar.xz");
  Assert.equal(uniqueFile(file).leafName, "archive.tar.xz");
  Assert.ok(!file.exists());

  file.create(Ci.nsIFile.NORMAL_FILE_TYPE, 0o600);
  registerCleanupFunction(() => file.remove(false));
  const second = file.clone();
  second.leafName = "archive(2).tar.xz";
  second.create(Ci.nsIFile.NORMAL_FILE_TYPE, 0o600);
  registerCleanupFunction(() => second.remove(false));

  const target = file.clone();
  Assert.equal(uniqueFile(target).leafName, "archive(3).tar.xz");
  Assert.equal(target.leafName, "archive(3).tar.xz");
  Assert.ok(!target.exists());
  Assert.ok(file.exists());
  Assert.ok(second.exists());
}

function run_test() {
  loadUtilsScript();
  test_urlSecurityCheck();
  test_uniqueFile();
}
