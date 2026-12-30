/* Any copyright is dedicated to the Public Domain.
 * http://creativecommons.org/publicdomain/zero/1.0/ */

"use strict";

const PRIMARY_PASSWORD = "omgsecret!";
const internalKeyToken = Cc[
  "@mozilla.org/security/internalkeytoken;1"
].createInstance(Ci.nsIPKCS11Token);

add_task(async function test_required_primary_password() {
  await setupPolicyEngineWithJson({
    policies: { PrimaryPassword: true },
  });

  let params = Cc["@mozilla.org/embedcomp/dialogparam;1"].createInstance(
    Ci.nsIDialogParamBlock
  );
  let objects = Cc["@mozilla.org/array;1"].createInstance(Ci.nsIMutableArray);
  objects.appendElement(internalKeyToken);
  params.objects = objects;

  await internalKeyToken.changePassword("", PRIMARY_PASSWORD);
  registerCleanupFunction(() =>
    internalKeyToken.changePassword(PRIMARY_PASSWORD, "")
  );

  let win = window.openDialog(
    "chrome://pippki/content/changepassword.xhtml",
    "",
    "",
    params
  );
  try {
    await BrowserTestUtils.waitForEvent(win, "load");
    let doc = win.document;
    let accept = doc.getElementById("set_password").getButton("accept");
    function input(id, value) {
      let field = doc.getElementById(id);
      field.value = value;
      field.dispatchEvent(new win.Event("input", { bubbles: true }));
    }

    input("oldpw", PRIMARY_PASSWORD);
    ok(accept.disabled, "The required password cannot be removed");
    input("pw1", "replacement");
    ok(accept.disabled, "The new password needs confirmation");
    input("pw2", "replacement");
    ok(!accept.disabled, "The required password can be changed");
    input("pw1", "");
    input("pw2", "");
    ok(accept.disabled, "Clearing both fields cannot enable removal");
  } finally {
    await BrowserTestUtils.closeWindow(win);
  }
});
