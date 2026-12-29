/* Any copyright is dedicated to the Public Domain.
   http://creativecommons.org/publicdomain/zero/1.0/ */

"use strict";

// TODO (bug 1928538): figure out what condition to wait for instead of setting
// an arbitrary timeout.
async function waitForUIUpdate() {
  /* eslint-disable mozilla/no-arbitrary-setTimeout */
  await new Promise(resolve => setTimeout(resolve, 500));
}

add_task(async function test_pref_toggles_menu() {
  registerCleanupFunction(async () => {
    await SpecialPowers.popPrefEnv();
  });
  // The pref observer only fires on change, and browser.toml sets the pref to
  // true, so we disable then re-enable the pref.
  await SpecialPowers.pushPrefEnv({
    set: [["browser.profiles.enabled", false]],
  });
  await SpecialPowers.pushPrefEnv({
    set: [["browser.profiles.enabled", true]],
  });
  await waitForUIUpdate();
  let menu = document.getElementById("profiles-menu");
  Assert.equal(menu.hidden, false, "menu should be visible when preffed on");
  await SpecialPowers.popPrefEnv();
  await waitForUIUpdate();
  Assert.equal(menu.hidden, true, "menu should be hidden when preffed off");
});

add_task(async function test_menu_contents_no_profiles() {
  registerCleanupFunction(async () => {
    await SpecialPowers.popPrefEnv();
  });
  await SpecialPowers.pushPrefEnv({
    set: [["browser.profiles.enabled", true]],
  });
  let popup = document.getElementById("menu_ProfilesPopup");

  // Uninit the service to simulate a user with no profiles.
  SelectableProfileService.uninit();
  await waitForUIUpdate();

  // Simulate opening the menu.
  let updated = new Promise(resolve => {
    popup.addEventListener(
      "popupshown",
      async () => {
        await waitForUIUpdate();
        resolve();
      },
      { once: true }
    );
  });
  popup.dispatchEvent(new MouseEvent("popupshowing", { bubbles: true }));
  popup.dispatchEvent(new MouseEvent("popupshown", { bubbles: true }));
  await updated;

  let newProfileMenuItem = popup.querySelector("#menu_newProfile");
  ok(!!newProfileMenuItem, "should be a 'new profile' menu item");
  let manageProfilesMenuItem = popup.querySelector("#menu_manageProfiles");
  ok(!!manageProfilesMenuItem, "should be a 'manage profiles' menu item");
  let profileMenuItems = popup.querySelectorAll("menuitem[profileid]");
  Assert.equal(
    profileMenuItems.length,
    0,
    "should not be any profile items in the menu"
  );
});

add_task(async function test_current_profile_marked() {
  registerCleanupFunction(async () => {
    await SelectableProfileService.uninit();
    await SpecialPowers.popPrefEnv();
  });

  await SpecialPowers.pushPrefEnv({
    set: [["browser.profiles.enabled", true]],
  });

  await initGroupDatabase();
  await SelectableProfileService.init();

  let currentProfile = SelectableProfileService.currentProfile;
  Assert.ok(currentProfile, "Should have a current profile");

  currentProfile.name = "Current Profile";
  await SelectableProfileService.updateProfile(currentProfile);

  let profileData1 = {
    name: "Profile 1",
    avatar: "book",
    themeId: "firefox-compact-light@mozilla.org",
    themeFg: "rgb(21,20,26)",
    themeBg: "rgb(240,240,244)",
    path: "profile1",
  };
  const profile1 = await SelectableProfileService.insertProfile(profileData1);

  let profileData2 = {
    name: "Profile 2",
    avatar: "briefcase",
    themeId: "firefox-compact-dark@mozilla.org",
    themeFg: "rgb(255,255,255)",
    themeBg: "rgb(28,27,34)",
    path: "profile2",
  };
  const profile2 = await SelectableProfileService.insertProfile(profileData2);

  await waitForUIUpdate();

  let popup = document.getElementById("menu_ProfilesPopup");

  let updated = new Promise(resolve => {
    popup.addEventListener(
      "popupshown",
      async () => {
        await waitForUIUpdate();
        resolve();
      },
      { once: true }
    );
  });
  popup.dispatchEvent(new MouseEvent("popupshowing", { bubbles: true }));
  popup.dispatchEvent(new MouseEvent("popupshown", { bubbles: true }));
  await updated;

  let profileMenuItems = popup.querySelectorAll("menuitem[profileid]");
  Assert.equal(
    profileMenuItems.length,
    3,
    "should have 3 profile items in the menu"
  );

  const profiles = new Map(
    [currentProfile, profile1, profile2].map(profile => [
      String(profile.id),
      profile,
    ])
  );
  for (const item of profileMenuItems) {
    const id = item.getAttribute("profileid");
    const profile = profiles.get(id);
    Assert.ok(profiles.delete(id), "Each profile appears exactly once");
    Assert.equal(
      item.classList.contains("current"),
      profile === currentProfile,
      "Only the active profile is marked as current"
    );
    if (profile !== currentProfile) {
      Assert.equal(
        item.getAttribute("label"),
        profile.name,
        "The label matches the launch target"
      );
    }
  }
});
