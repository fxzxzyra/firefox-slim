/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

do_get_profile();

async function installDistributionIni(contents) {
  const dir = PathUtils.join(PathUtils.profileDir, "distribution");
  const path = PathUtils.join(dir, "distribution.ini");
  const pref = "distribution.testing.loadFromProfile";
  Services.prefs.setBoolPref(pref, true);
  registerCleanupFunction(async () => {
    Services.prefs.clearUserPref(pref);
    await IOUtils.remove(path, { ignoreAbsent: true });
  });

  await IOUtils.makeDirectory(dir);
  if (contents === undefined) {
    await IOUtils.copy(do_get_file("distribution.ini").path, path);
  } else {
    await IOUtils.writeUTF8(path, contents);
  }
  return path;
}
