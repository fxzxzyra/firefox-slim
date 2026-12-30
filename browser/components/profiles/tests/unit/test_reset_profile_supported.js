/* Any copyright is dedicated to the Public Domain.
https://creativecommons.org/publicdomain/zero/1.0/ */

"use strict";

let { ResetProfile } = ChromeUtils.importESModule(
  "resource://gre/modules/ResetProfile.sys.mjs"
);

add_task(async function test_resetSupportForProfiles() {
  let profileService = Cc["@mozilla.org/toolkit/profile-service;1"].getService(
    Ci.nsIToolkitProfileService
  );

  const SelectableProfileService = getSelectableProfileService();

  Assert.equal(
    SelectableProfileService.currentProfile,
    null,
    "Should not have a current selectable profile"
  );
  Assert.equal(
    profileService.currentProfile,
    null,
    "Should not have a current toolkit profile"
  );
  Assert.ok(
    !ResetProfile.resetSupported(),
    "Reset should not be supported because we don't have a current profile"
  );

  selectStartupProfile();

  Assert.equal(
    SelectableProfileService.currentProfile,
    null,
    "Should not have a current selectable profile"
  );
  Assert.ok(profileService.currentProfile, "Should now have a current profile");
  Assert.ok(
    ResetProfile.resetSupported(),
    "Reset should now be supported because we have a current toolkit profile"
  );

  const ProfilesDatastoreService = getProfilesDatastoreService();
  await ProfilesDatastoreService.init();
  await SelectableProfileService.init();
  await SelectableProfileService.maybeSetupDataStore();

  Assert.ok(
    SelectableProfileService.currentProfile,
    "Should now have a current selectable profile"
  );
  Assert.ok(
    ResetProfile.resetSupported(),
    "Reset should still be supported with a current selectable profile"
  );
});
