/* Any copyright is dedicated to the Public Domain.
   http://creativecommons.org/publicdomain/zero/1.0/ */

const { FileTestUtils } = ChromeUtils.importESModule(
  "resource://testing-common/FileTestUtils.sys.mjs"
);

add_task(function test_utility_directory() {
  const directory = FileTestUtils.getTempFile("test-utilities");
  directory.create(Ci.nsIFile.DIRECTORY_TYPE, 0o700);
  const utility = directory.clone();
  utility.append("helper");
  utility.create(Ci.nsIFile.NORMAL_FILE_TYPE, 0o600);
  const original = Services.env.get("MOZ_TEST_UTILS_DIR");
  try {
    Services.env.set("MOZ_TEST_UTILS_DIR", directory.path);
    Assert.equal(FileTestUtils.getTestUtilityFile("helper").path, utility.path);
    Assert.throws(
      () => FileTestUtils.getTestUtilityFile("missing"),
      /Test utility does not exist/
    );
    Assert.throws(
      () => FileTestUtils.getTestUtilityFile("."),
      /Test utility does not exist/
    );
    Services.env.set("MOZ_TEST_UTILS_DIR", "relative-directory");
    Assert.throws(
      () => FileTestUtils.getTestUtilityFile("helper"),
      /absolute utility directory/
    );
    Services.env.set("MOZ_TEST_UTILS_DIR", "");
    Assert.throws(
      () => FileTestUtils.getTestUtilityFile("helper"),
      /absolute utility directory/
    );
  } finally {
    Services.env.set("MOZ_TEST_UTILS_DIR", original);
    directory.remove(true);
  }
});
