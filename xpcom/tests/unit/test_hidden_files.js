function run_test() {
  for (const name of [".hidden", "visible"]) {
    const file = do_get_tempdir();
    file.append(name);
    file.createUnique(Ci.nsIFile.NORMAL_FILE_TYPE, 0o600);
    try {
      Assert.equal(file.isHidden(), name == ".hidden");
    } finally {
      file.remove(false);
    }
  }
}
