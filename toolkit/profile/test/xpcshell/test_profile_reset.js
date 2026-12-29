/* Any copyright is dedicated to the Public Domain.
   http://creativecommons.org/publicdomain/zero/1.0/ */

/*
 * Tests that from an empty database with profile reset requested a new profile
 * is still created.
 */

add_task(async () => {
  let { profile: selectedProfile, didCreate } = selectStartupProfile([], true);
  // With no profile to reset, startup creates a new one.
  checkStartupReason("firstrun-created-default");
  checkProfileService();

  let hash = xreDirProvider.getInstallHash();
  let profileData = readProfilesIni();

  Assert.ok(
    profileData.options.startWithLastProfile,
    "Should be set to start with the last profile."
  );
  Assert.equal(
    profileData.profiles.length,
    1,
    "Only the dedicated profile should be created."
  );

  const profile = profileData.profiles[0];
  Assert.equal(profile.name, DEDICATED_NAME, "Should have the right name.");
  Assert.ok(!profile.default, "Should not be marked as the old-style default.");

  Assert.equal(
    Object.keys(profileData.installs).length,
    1,
    "Should be only one known install."
  );
  Assert.equal(
    profileData.installs[hash].default,
    profile.path,
    "Should have taken the new profile as the default for the current install."
  );
  Assert.ok(
    profileData.installs[hash].locked,
    "Should have locked as we created this profile."
  );

  checkProfileService(profileData);

  Assert.ok(didCreate, "Should have created a new profile.");
  Assert.equal(
    selectedProfile.name,
    profile.name,
    "Should be using the right profile."
  );
});
