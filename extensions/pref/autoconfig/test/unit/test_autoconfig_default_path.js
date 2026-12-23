/* Any copyright is dedicated to the Public Domain.
   http://creativecommons.org/publicdomain/zero/1.0/ */

const { updateAppInfo } = ChromeUtils.importESModule(
  "resource://testing-common/AppInfo.sys.mjs"
);

async function run_test() {
  const previous = Services.env.get("MOZ_SYSTEM_CONFIG_DIR");
  Services.env.set("MOZ_SYSTEM_CONFIG_DIR", "");
  registerCleanupFunction(() =>
    Services.env.set("MOZ_SYSTEM_CONFIG_DIR", previous)
  );
  updateAppInfo();

  try {
    Services.dirsvc.undefine("SysConfD");
  } catch (e) {}
  let defaultSysConfD = Services.dirsvc.get("SysConfD", Ci.nsIFile);
  const prefix = (await IOUtils.exists("/.flatpak-info")) ? "/app/etc" : "/etc";
  equal(
    `${prefix}/xpcshell`,
    defaultSysConfD.path,
    "SysConfD uses the system configuration root"
  );
}
