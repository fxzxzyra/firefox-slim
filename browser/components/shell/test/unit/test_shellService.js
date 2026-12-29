/* Any copyright is dedicated to the Public Domain.
   https://creativecommons.org/publicdomain/zero/1.0/ */

"use strict";

add_task(function test_shared_shell_service() {
  const service = Cc["@mozilla.org/toolkit/shell-service;1"];
  const toolkit = service.getService(Ci.nsIToolkitShellService);
  const desktop = service.getService(Ci.nsIGNOMEShellService);
  Assert.equal(
    desktop.QueryInterface(Ci.nsISupports),
    toolkit.QueryInterface(Ci.nsISupports)
  );
  Assert.equal(typeof toolkit.isDefaultApplication(), "boolean");
  Assert.equal(typeof desktop.isDefaultForScheme("https"), "boolean");
});
