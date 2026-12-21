/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

/**
 * CSV files use the browser's default text/csv type even when another mapping
 * advertises a spreadsheet application.
 */
function run_test() {
  const category = "ext-to-type-mapping";
  const extension = "csv";
  let previous = null;
  try {
    previous = Services.catMan.getCategoryEntry(category, extension);
  } catch (error) {
    if (error.result !== Cr.NS_ERROR_NOT_AVAILABLE) {
      throw error;
    }
  }
  registerCleanupFunction(() => {
    if (previous !== null) {
      Services.catMan.addCategoryEntry(
        category,
        extension,
        previous,
        false,
        true
      );
    } else {
      Services.catMan.deleteCategoryEntry(category, extension, false);
    }
  });
  Services.catMan.addCategoryEntry(
    category,
    extension,
    "application/vnd.ms-excel",
    false,
    true
  );

  const mimeService = Cc["@mozilla.org/mime;1"].getService(Ci.nsIMIMEService);
  for (const value of ["csv", "CSV", "cSv"]) {
    Assert.equal(mimeService.getTypeFromExtension(value), "text/csv");
  }
}
