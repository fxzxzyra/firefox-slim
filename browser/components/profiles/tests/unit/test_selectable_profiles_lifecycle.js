/* Any copyright is dedicated to the Public Domain.
https://creativecommons.org/publicdomain/zero/1.0/ */

"use strict";

const EXPECTED_PERMISSIONS = 0o700;

add_task(async function test_SelectableProfileLifecycle() {
  startProfileService();

  const SelectableProfileService = getSelectableProfileService();
  const ProfilesDatastoreService = getProfilesDatastoreService();

  await ProfilesDatastoreService.init();

  Services.prefs.setBoolPref("browser.profiles.enabled", false);
  Services.prefs.setBoolPref("browser.profiles.created", false);
  await SelectableProfileService.init();
  Assert.ok(
    !SelectableProfileService.isEnabled,
    "Service should not be enabled"
  );

  Services.prefs.setBoolPref("browser.profiles.enabled", true);
  await SelectableProfileService.init();
  Assert.ok(
    SelectableProfileService.isEnabled,
    "Service should now be enabled"
  );

  Assert.equal(
    Glean.profiles.active.testGetValue(),
    false,
    "profiles.active should be false before profiles are created"
  );

  let profiles = await SelectableProfileService.getAllProfiles();

  Assert.ok(!profiles.length, "No selectable profiles exist yet");

  await SelectableProfileService.maybeSetupDataStore();
  let currentProfile = SelectableProfileService.currentProfile;

  const leafName = (await currentProfile.rootDir).leafName;

  const profilePath = PathUtils.join(
    Services.dirsvc.get("DefProfRt", Ci.nsIFile).path,
    leafName
  );

  let profileDirExists = await IOUtils.exists(profilePath);
  const profileLocalPath = PathUtils.join(
    Services.dirsvc.get("DefProfLRt", Ci.nsIFile).path,
    leafName
  );
  let profileLocalDirExists = await IOUtils.exists(profileLocalPath);

  Assert.ok(
    profileDirExists,
    `Profile dir was successfully created at ${profilePath}`
  );
  Assert.ok(
    profileLocalDirExists,
    `Profile local dir was successfully created at ${profileLocalPath}`
  );

  profiles = await SelectableProfileService.getAllProfiles();

  Assert.equal(profiles.length, 1, "One selectable profile exists");

  Assert.equal(
    Glean.profiles.active.testGetValue(),
    true,
    "profiles.active should be true after profile creation"
  );

  let selectableProfile = profiles[0];

  Assert.equal(
    selectableProfile.id,
    SelectableProfileService.currentProfile.id,
    "Should be the selected profile."
  );

  let profile = await SelectableProfileService.getProfile(selectableProfile.id);

  for (let attr of ["id", "name", "path"]) {
    Assert.equal(
      profile[attr],
      currentProfile[attr],
      `We got the correct profile ${attr}`
    );

    Assert.equal(
      selectableProfile[attr],
      currentProfile[attr],
      `We got the correct profile ${attr}`
    );
  }

  selectableProfile.name = "updatedTestProfile";
  selectableProfile.theme = {
    themeId: "lightTheme",
    themeFg: "#e2e1e3",
    themeBg: "010203",
  };

  await updateNotified();

  profile = await SelectableProfileService.getProfile(selectableProfile.id);

  Assert.equal(
    profile.name,
    "updatedTestProfile",
    "We got the correct profile name: updatedTestProfile"
  );

  await SelectableProfileService.setDBPref("test.deleted", true);
  await SelectableProfileService.deleteDBPref("test.deleted");
  await SelectableProfileService.setDBPref("test.disabled", false);

  let newProfile = await createTestProfile({ name: "New profile" });

  await updateNotified();

  let rootDir = await newProfile.rootDir;
  let localDir = PathUtils.join(
    Services.dirsvc.get("DefProfLRt", Ci.nsIFile).path,
    rootDir.leafName
  );

  profileDirExists = await IOUtils.exists(rootDir.path);
  profileLocalDirExists = await IOUtils.exists(localDir);
  Assert.ok(profileDirExists, "Profile dir was successfully created");
  Assert.ok(
    profileLocalDirExists,
    "Profile local dir was successfully created"
  );

  Assert.equal(
    (await IOUtils.stat(rootDir.path)).permissions,
    EXPECTED_PERMISSIONS,
    "Profile dir should have the correct permissions"
  );
  Assert.equal(
    (await IOUtils.stat(localDir)).permissions,
    EXPECTED_PERMISSIONS,
    "Profile local dir should have the correct permissions"
  );

  let times = PathUtils.join(rootDir.path, "times.json");
  Assert.ok(await IOUtils.exists(times), "times.json should exist");
  let json = await IOUtils.readJSON(times);
  Assert.ok(
    json.created <= Date.now() && json.created >= Date.now() - 30000,
    "Should have been created roughly now."
  );

  const prefs = new Map();
  const addPref = (_kind, name, value) => prefs.set(name, value);
  Services.prefs.parsePrefsFromBuffer(
    await IOUtils.read(PathUtils.join(rootDir.path, "prefs.js")),
    {
      onStringPref: addPref,
      onBoolPref: addPref,
      onIntPref: addPref,
      onError(message) {
        Assert.ok(false, message);
      },
    }
  );
  Assert.ok(!prefs.has("test.deleted"));
  Assert.strictEqual(prefs.get("test.disabled"), false);
  Assert.strictEqual(prefs.get("browser.profiles.enabled"), true);
  Assert.strictEqual(prefs.get("browser.profiles.created"), true);
  Assert.strictEqual(
    prefs.get("toolkit.profiles.storeID"),
    getProfileService().currentProfile.storeID
  );

  profiles = await SelectableProfileService.getAllProfiles();
  Assert.equal(profiles.length, 2, "Should now be two profiles.");

  Assert.equal(
    Glean.profiles.profileCount.testGetValue(),
    2,
    "profiles.profile_count should be 2 after adding a profile"
  );

  await SelectableProfileService.deleteProfile(newProfile);
  await updateNotified();

  profiles = await SelectableProfileService.getAllProfiles();
  Assert.equal(profiles.length, 1, "Should now be one profiles.");

  Assert.equal(
    Glean.profiles.profileCount.testGetValue(),
    1,
    "profiles.profile_count should be 1 after deleting a profile"
  );

  profileDirExists = await IOUtils.exists(rootDir.path);
  profileLocalDirExists = await IOUtils.exists(localDir);
  Assert.ok(!profileDirExists, "Profile dir was successfully removed");
  Assert.ok(
    !profileLocalDirExists,
    "Profile local dir was successfully removed"
  );
});
