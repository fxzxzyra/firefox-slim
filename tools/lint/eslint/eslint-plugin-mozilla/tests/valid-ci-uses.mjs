/* Any copyright is dedicated to the Public Domain.
 * http://creativecommons.org/publicdomain/zero/1.0/ */

// ------------------------------------------------------------------------------
// Requirements
// ------------------------------------------------------------------------------

import rule from "../lib/rules/valid-ci-uses.mjs";
import { RuleTester } from "eslint";

const ruleTester = new RuleTester();

// ------------------------------------------------------------------------------
// Tests
// ------------------------------------------------------------------------------

function invalidCode(code, messageId, data) {
  return { code, errors: [{ messageId, data }] };
}

process.env.MOZ_XPT_ARTIFACTS_DIR = `${import.meta.dirname}/xpidl`;

ruleTester.run("valid-ci-uses", rule, {
  valid: [
    "Ci.nsIURIFixup",
    "Ci.nsIURIFixup.FIXUP_FLAG_NONE",
    "Ci.nsIDocShell.typeContent",
    "Ci.mozISandboxReporter",
    "Ci.nsICodeCoverage",
  ],
  invalid: [
    invalidCode("Ci.nsIDocShell.UNKNOWN_CONSTANT", "unknownProperty", {
      interface: "nsIDocShell",
      property: "UNKNOWN_CONSTANT",
    }),
    invalidCode("Ci.nsIURIFixup.UNKNOWN_CONSTANT", "unknownProperty", {
      interface: "nsIURIFixup",
      property: "UNKNOWN_CONSTANT",
    }),
    invalidCode("Ci.nsIFoo", "unknownInterface", {
      interface: "nsIFoo",
    }),
    invalidCode("Ci.nsIGNOMEShellService", "unknownInterface", {
      interface: "nsIGNOMEShellService",
    }),
  ],
});
