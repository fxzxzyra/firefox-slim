/* Any copyright is dedicated to the Public Domain.
   http://creativecommons.org/publicdomain/zero/1.0/ */

"use strict";

const SECTION_PREF = "browser.preferences.notifications-section.enabled";

// The www. prefix is stripped for display, so these sort alpha, beta, gamma.
const SITES = [
  ["https://beta.example.com", Services.perms.ALLOW_ACTION],
  ["https://www.alpha.example.com", Services.perms.DENY_ACTION],
  ["https://gamma.example.org", Services.perms.ALLOW_ACTION],
];
const ORIGINS = SITES.map(([origin]) => origin);
const SORTED_HOSTS = [
  "alpha.example.com",
  "beta.example.com",
  "gamma.example.org",
];

function addPermission(origin, capability) {
  PermissionTestUtils.add(origin, "desktop-notification", capability);
}

function removePermission(origin) {
  PermissionTestUtils.remove(origin, "desktop-notification");
}

function getRows(control) {
  return [...control.querySelectorAll("moz-box-item:not([slot='header'])")];
}

function getTestRows(control) {
  return getRows(control).filter(row =>
    ORIGINS.includes(row.getAttribute("value"))
  );
}

async function openNotificationsPane() {
  let tab = await openPrefsTab("notifications");
  let win = tab.linkedBrowser.contentWindow;
  let control = await settingControlRenders("notification-sites-list", win);
  await control.controlEl.updateComplete;
  return { tab, win, control };
}

add_setup(async function () {
  await SpecialPowers.pushPrefEnv({ set: [[SECTION_PREF, true]] });

  for (let [origin, capability] of SITES) {
    addPermission(origin, capability);
  }
  registerCleanupFunction(() => {
    for (let origin of ORIGINS) {
      removePermission(origin);
    }
  });
});

add_task(async function test_hidden_without_pref() {
  await SpecialPowers.pushPrefEnv({ set: [[SECTION_PREF, false]] });
  let tab = await openPrefsTab("permissionsData");
  let win = tab.linkedBrowser.contentWindow;

  let entry = await settingControlRenders("notificationSettingsEntry", win);
  ok(entry.hidden, "Entry row is hidden while the section pref is off");
  ok(
    entry.closest("setting-group").hasAttribute("data-hidden-by-setting-group"),
    "Its card is hidden too, so the shipped page is unchanged"
  );

  BrowserTestUtils.removeTab(tab);

  info("The sub-page is not reachable by URL either");
  tab = await openPrefsTab("notifications");
  win = tab.linkedBrowser.contentWindow;
  ok(
    !win.document.querySelector('[data-category="paneNotifications"]'),
    "No Notifications pane was registered"
  );
  isnot(
    win.history.state?.category,
    "notifications",
    "Deep linking falls back to the default pane"
  );

  BrowserTestUtils.removeTab(tab);
  await SpecialPowers.popPrefEnv();
});

add_task(async function test_entry_card_and_deep_link() {
  let tab = await openPrefsTab("permissionsData");
  let win = tab.linkedBrowser.contentWindow;

  let entry = await settingControlRenders("notificationSettingsEntry", win);
  await entry.controlEl.updateComplete;

  ok(!entry.hidden, "Entry row is shown while the section pref is on");
  ok(
    !getSettingControl("notificationSettingsButton", win).hidden,
    "The legacy row stays until bug 2073605, so permissions can still be removed"
  );

  let paneShown = waitForPaneChange("notifications", win);
  synthesizeClick(entry.controlEl);
  await paneShown;

  BrowserTestUtils.removeTab(tab);

  info("about:preferences#notifications reaches the sub-page directly");
  let { tab: deepLinkTab, control } = await openNotificationsPane();
  is(getTestRows(control).length, SITES.length, "Deep link shows stored sites");
  BrowserTestUtils.removeTab(deepLinkTab);
});

add_task(async function test_site_list() {
  let { tab, win, control } = await openNotificationsPane();

  Assert.deepEqual(
    getTestRows(control).map(row => row.label),
    SORTED_HOSTS,
    "Every origin with a stored decision is listed, sorted by display host"
  );
  const { getNotificationSites } = ChromeUtils.importESModule(
    "chrome://browser/content/preferences/config/notification-permissions.mjs"
  );
  const sites = getNotificationSites();
  Assert.deepEqual(
    sites.map(({ origin, capability }) => [origin, capability]),
    [SITES[1], SITES[0], SITES[2]],
    "Sorting preserves each origin's allow or block decision"
  );
  Assert.deepEqual(
    getRows(control).map(row => row.getAttribute("value")),
    sites.map(site => site.origin),
    "Each display host retains the full origin of its permission"
  );
  let header = control.querySelector("moz-box-item[slot='header']");
  let stateHeading = header.querySelector("[slot='actions']");
  ok(
    stateHeading,
    "The header row labels the state column while there are rows to state"
  );
  // The state heading is slotted, so it misses the class that weights the
  // item's own label and has to be weighted separately.
  is(
    win.getComputedStyle(stateHeading).fontWeight,
    win.getComputedStyle(header.shadowRoot.querySelector(".label")).fontWeight,
    "Both column headings are weighted the same"
  );

  info("The list excludes the same permissions the dialog excludes");
  // Granted in a private window, so it never persists.
  let privatePrincipal = Services.scriptSecurityManager.createContentPrincipal(
    Services.io.newURI("https://private.example.com"),
    { privateBrowsingId: 1 }
  );
  PermissionTestUtils.add(
    privatePrincipal,
    "desktop-notification",
    Services.perms.ALLOW_ACTION
  );
  // Neither allowed nor blocked, so there is no decision to state.
  addPermission("https://prompt.example.com", Services.perms.PROMPT_ACTION);
  // A permission that does belong in the list, so the assertion below runs
  // against a refreshed list rather than one that has not caught up.
  addPermission("https://zeta.example.com", Services.perms.ALLOW_ACTION);
  await BrowserTestUtils.waitForMutationCondition(
    control,
    { childList: true, subtree: true },
    () =>
      getRows(control).some(
        row => row.getAttribute("value") == "https://zeta.example.com"
      )
  );

  Assert.deepEqual(
    getRows(control).map(row => row.label),
    [...SORTED_HOSTS, "zeta.example.com"],
    "Neither the private grant nor the prompt permission is listed"
  );

  PermissionTestUtils.remove(privatePrincipal, "desktop-notification");
  removePermission("https://prompt.example.com");
  removePermission("https://zeta.example.com");
  BrowserTestUtils.removeTab(tab);
});

add_task(async function test_live_refresh() {
  let { tab, control } = await openNotificationsPane();
  let hasDelta = () =>
    getRows(control).some(
      row => row.getAttribute("value") == "https://delta.example.com"
    );

  info("A permission granted elsewhere appears without a reload");
  addPermission("https://delta.example.com", Services.perms.ALLOW_ACTION);
  await BrowserTestUtils.waitForMutationCondition(
    control,
    { childList: true, subtree: true },
    hasDelta
  );

  removePermission("https://delta.example.com");
  await BrowserTestUtils.waitForMutationCondition(
    control,
    { childList: true, subtree: true },
    () => !hasDelta()
  );
  Assert.deepEqual(
    getRows(control).map(row => row.label),
    SORTED_HOSTS,
    "Revoking the new permission leaves the original sites intact"
  );

  BrowserTestUtils.removeTab(tab);
});

add_task(async function test_search() {
  let { tab, win, control } = await openNotificationsPane();
  let filter = win.document.getElementById("notificationsFilter");

  async function search(query, predicate) {
    filter.focus();
    filter.inputEl.select();
    EventUtils.sendString(query, win);
    await BrowserTestUtils.waitForMutationCondition(
      control,
      { childList: true, subtree: true },
      predicate
    );
  }

  await search("beta", () => getTestRows(control).length == 1);
  Assert.deepEqual(
    getTestRows(control).map(row => row.label),
    ["beta.example.com"],
    "Typing filters the list to matching hosts"
  );

  await search("ËXAMPLE", () => getTestRows(control).length == SITES.length);
  Assert.deepEqual(
    getTestRows(control).map(row => row.label),
    SORTED_HOSTS,
    "Matching ignores diacritics and case"
  );

  await search("nothinghere", () =>
    control.querySelector("#notifications-no-results")
  );
  is(getTestRows(control).length, 0, "No rows are left when nothing matches");
  ok(!control.querySelector("#notifications-empty"), "Stored sites still exist");
  ok(
    !control.querySelector("moz-box-item[slot='header'] [slot='actions']"),
    "No state column without matches"
  );

  filter.clear();
  await BrowserTestUtils.waitForMutationCondition(
    control,
    { childList: true, subtree: true },
    () => getTestRows(control).length == 3
  );
  ok(!control.querySelector("#notifications-no-results"), "The filter is reset");
  Assert.deepEqual(
    getTestRows(control).map(row => row.label),
    SORTED_HOSTS,
    "Clearing the search restores the full list"
  );

  BrowserTestUtils.removeTab(tab);
});

add_task(async function test_empty_state() {
  for (let origin of ORIGINS) {
    removePermission(origin);
  }

  let { tab, win, control } = await openNotificationsPane();

  ok(
    control.querySelector("#notifications-empty"),
    "The card shows an empty state rather than a blank list"
  );
  const header = control.querySelector("moz-box-item[slot='header']");
  ok(!header.querySelector("[slot='actions']"), "No state column without sites");
  ok(!control.querySelector("#notifications-no-results"), "No active search");
  ok(
    win.document.getElementById("notificationsFilter"),
    "The search box is still shown over an empty list"
  );

  let paneShown = waitForPaneChange("permissionsData", win);
  win.location.hash = "permissionsData";
  await paneShown;

  let entry = await settingControlRenders("notificationSettingsEntry", win);
  await entry.controlEl.updateComplete;
  ok(!entry.hidden, "The empty list remains accessible from settings");

  BrowserTestUtils.removeTab(tab);

  for (let [origin, capability] of SITES) {
    addPermission(origin, capability);
  }
});

// Last, because the permission manager refuses to remove EXPIRE_POLICY
// permissions, so this task has to clear the whole store to clean up.
add_task(async function test_policy_duplicate_excluded() {
  for (let origin of [
    "https://policy.example.com",
    "https://policy.example.com.",
  ]) {
    PermissionTestUtils.add(
      origin,
      "desktop-notification",
      Services.perms.ALLOW_ACTION,
      Services.perms.EXPIRE_POLICY,
      0
    );
  }

  let { tab, control } = await openNotificationsPane();

  Assert.deepEqual(
    getRows(control).map(row => row.label),
    [...SORTED_HOSTS, "policy.example.com"],
    "A policy permission repeated for the trailing dot host is listed once"
  );

  BrowserTestUtils.removeTab(tab);
  Services.perms.removeAll();
});
