/* Any copyright is dedicated to the Public Domain.
   https://creativecommons.org/publicdomain/zero/1.0/ */

"use strict";

add_task(async function test_shared_shell_service() {
  const shell = Cc["@mozilla.org/browser/shell-service;1"].getService(
    Ci.nsIShellService
  );
  const desktop = shell.QueryInterface(Ci.nsIGNOMEShellService);
  const toolkit = shell.QueryInterface(Ci.nsIToolkitShellService);
  const registered = Cc["@mozilla.org/toolkit/shell-service;1"].getService(
    Ci.nsIToolkitShellService
  );

  Assert.equal(
    desktop.QueryInterface(Ci.nsISupports),
    toolkit.QueryInterface(Ci.nsISupports)
  );
  Assert.equal(
    registered.QueryInterface(Ci.nsISupports),
    toolkit.QueryInterface(Ci.nsISupports)
  );
  Assert.equal(typeof toolkit.isDefaultApplication(), "boolean");
  Assert.equal(typeof shell.isDefaultBrowser(false), "boolean");
  Assert.equal(typeof (await shell.isDefaultBrowserAsync(true)), "boolean");
});
