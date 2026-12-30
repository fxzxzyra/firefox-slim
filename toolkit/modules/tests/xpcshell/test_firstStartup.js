"use strict";

const { FirstStartup } = ChromeUtils.importESModule(
  "resource://gre/modules/FirstStartup.sys.mjs"
);
const { updateAppInfo } = ChromeUtils.importESModule(
  "resource://testing-common/AppInfo.sys.mjs"
);

const PREF_CATEGORY_TASKS = "first-startup.category-tasks-enabled";
const CATEGORY_NAME = "first-startup-new-profile";
const TEST_MODULE = "resource://test/FirstStartupCategoryModule.sys.mjs";
const CATEGORY_TASK_TOPIC = "first-startup-category-task-called";

let calls = 0;

add_setup(async function setup() {
  do_get_profile();
  Services.fog.initializeFOG();
  updateAppInfo();
  Services.catMan.deleteCategory(CATEGORY_NAME);
  const added = TestUtils.topicObserved("xpcom-category-entry-added");
  Services.catMan.addCategoryEntry(
    CATEGORY_NAME,
    TEST_MODULE,
    "FirstStartupCategoryModule.firstStartupNewProfile",
    false,
    false
  );
  await added;

  const onTask = () => calls++;
  Services.obs.addObserver(onTask, CATEGORY_TASK_TOPIC);
  registerCleanupFunction(() => {
    Services.obs.removeObserver(onTask, CATEGORY_TASK_TOPIC);
    Services.catMan.deleteCategoryEntry(CATEGORY_NAME, TEST_MODULE, false);
    Services.prefs.clearUserPref(PREF_CATEGORY_TASKS);
  });
});

async function checkStartup(newProfile, enabled, expectedState) {
  FirstStartup.resetForTesting();
  Services.prefs.setBoolPref(PREF_CATEGORY_TASKS, enabled);
  calls = 0;
  await GleanPings.firstStartup.testSubmission(
    () => {
      Assert.equal(FirstStartup.state, expectedState);
      Assert.equal(Glean.firstStartup.statusCode.testGetValue(), expectedState);
      Assert.equal(Glean.firstStartup.newProfile.testGetValue(), newProfile);
      const taskTime = Glean.firstStartup.categoryTasksTime.testGetValue();
      const elapsed = Glean.firstStartup.elapsed.testGetValue();
      if (newProfile && enabled) {
        Assert.equal(calls, 1);
        Assert.ok(Number.isInteger(taskTime) && taskTime >= 0);
        Assert.lessOrEqual(taskTime, elapsed);
      } else {
        Assert.equal(calls, 0);
        Assert.equal(taskTime, null);
        Assert.equal(elapsed, newProfile ? 0 : null);
      }
    },
    () => FirstStartup.init(newProfile)
  );
}

add_task(async function test_categoryTasks_called() {
  await checkStartup(true, true, FirstStartup.SUCCESS);
});

add_task(async function test_categoryTasks_disabled_by_pref() {
  await checkStartup(true, false, FirstStartup.UNSUPPORTED);
});

add_task(async function test_existing_profile() {
  await checkStartup(false, true, FirstStartup.NOT_STARTED);
});
