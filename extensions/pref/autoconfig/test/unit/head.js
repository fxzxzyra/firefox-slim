/* Any copyright is dedicated to the Public Domain.
 * http://creativecommons.org/publicdomain/zero/1.0/ */

/* exported getAutoConfigTestDirectory */

function getAutoConfigTestDirectory() {
  const directory = do_get_tempdir().clone();
  directory.append("autoconfig-system");
  directory.createUnique(Ci.nsIFile.DIRECTORY_TYPE, 0o700);
  const original = Services.dirsvc.get("SysConfD", Ci.nsIFile);
  Services.dirsvc.undefine("SysConfD");
  Services.dirsvc.set("SysConfD", directory);
  registerCleanupFunction(() => {
    Services.dirsvc.undefine("SysConfD");
    Services.dirsvc.set("SysConfD", original);
    directory.remove(true);
  });
  return directory;
}
