function run_test() {
  const homeDir = Services.dirsvc.get("Home", Ci.nsIFile);
  const expected = Cc["@mozilla.org/file/local;1"].createInstance(Ci.nsIFile);
  expected.initWithPath(Services.env.get("HOME"));
  Assert.equal(homeDir.path, expected.path);
}
