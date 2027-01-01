"use strict";

const { NimbusTestUtils } = ChromeUtils.importESModule(
  "resource://testing-common/NimbusTestUtils.sys.mjs"
);
const { ExperimentAPI } = ChromeUtils.importESModule(
  "resource://nimbus/ExperimentAPI.sys.mjs"
);
const { FirefoxLabs } = ChromeUtils.importESModule(
  "resource://nimbus/FirefoxLabs.sys.mjs"
);

NimbusTestUtils.init(this);

function withAboutStudies() {
  return function (testFunc) {
    return async args =>
      BrowserTestUtils.withNewTab("about:studies", async browser =>
        testFunc({ ...args, browser })
      );
  };
}

// Test that the learn more element is displayed correctly
decorate_task(
  withPrefEnv({
    set: [["app.support.baseURL", "https://example.com/%OS%/"]],
  }),
  withAboutStudies(),
  async function testLearnMore({ browser }) {
    const loaded = BrowserTestUtils.browserLoaded(browser);
    await SpecialPowers.spawn(browser, [], async () => {
      const doc = content.document;
      await ContentTaskUtils.waitForCondition(() =>
        doc.getElementById("shield-studies-learn-more")
      );
      doc.getElementById("shield-studies-learn-more").click();
    });
    await loaded;

    const location = browser.currentURI.spec;
    is(
      location,
      Services.urlFormatter.formatURL("https://example.com/%OS%/shield"),
      "Clicking Learn More opens the correct page on SUMO."
    );
    ok(!location.includes("%OS%"), "The Learn More URL is formatted.");
  }
);

decorate_task(
  withPrefEnv({ set: [["app.shield.optoutstudies.enabled", false]] }),
  withAboutStudies(),
  async function testUpdatePreferencesWhileOptedOut({ browser }) {
    let loadPromise = BrowserTestUtils.firstBrowserLoaded(window);

    // We have to use gBrowser instead of browser in most spots since we're
    // dealing with a new tab outside of the about:studies tab.
    const tab = await BrowserTestUtils.switchTab(gBrowser, () => {
      SpecialPowers.spawn(browser, [], async () => {
        const doc = content.document;
        await ContentTaskUtils.waitForCondition(() =>
          doc.getElementById("shield-studies-update-preferences")
        );
        content.document
          .getElementById("shield-studies-update-preferences")
          .click();
      });
    });

    await loadPromise;

    const location = gBrowser.currentURI.spec;
    is(
      location,
      "about:preferences#permissionsData",
      "Clicking Update Preferences opens the privacy section of the new about:preferences."
    );

    BrowserTestUtils.removeTab(tab);
  }
);

// Test that a message is shown when no studies have been run
decorate_task(
  withAboutStudies(),
  async function testStudyListingNoStudies({ browser }) {
    await SpecialPowers.spawn(browser, [], async () => {
      const doc = content.document;
      await ContentTaskUtils.waitForCondition(
        () => doc.querySelectorAll(".study-list-info").length
      );
      const studyRows = doc.querySelectorAll(".study-list .study");
      is(studyRows.length, 0, "There should be no studies");
    });
  }
);

// Test for bug 1498940 - detects studies disabled when only study opt-out is set
decorate_task(
  withPrefEnv({
    set: [
      ["datareporting.healthreport.uploadEnabled", true],
      ["app.shield.optoutstudies.enabled", false],
    ],
  }),
  async function testStudyListingStudiesOptOut() {
    Assert.ok(
      !(await AboutStudies.aboutStudies.getStudiesEnabled()),
      "Opting out prevents new studies"
    );
    await SpecialPowers.pushPrefEnv({
      set: [["app.shield.optoutstudies.enabled", true]],
    });
    try {
      Assert.ok(
        await AboutStudies.aboutStudies.getStudiesEnabled(),
        "Enabling studies with telemetry allows new studies"
      );
    } finally {
      await SpecialPowers.popPrefEnv();
    }
  }
);

add_task(async function test_nimbus_about_studies_experiment() {
  const recipe = NimbusTestUtils.factories.recipe("about-studies-foo");
  const {
    branch: { slug: activeBranchSlug },
  } = await ExperimentAPI.manager.enroll(recipe, "test");
  await BrowserTestUtils.withNewTab(
    { gBrowser, url: "about:studies", activeBranchSlug },
    async browser => {
      const [name, renderedBranchSlug] = await SpecialPowers.spawn(
        browser,
        [],
        async () => {
          await ContentTaskUtils.waitForCondition(
            () => content.document.querySelector(".nimbus .remove-button"),
            "waiting for page to load"
          );
          return [
            content.document.querySelector(".study-name").innerText,
            content.document.querySelector(".study-branch-slug").innerText,
          ];
        }
      );
      Assert.equal(
        name,
        recipe.userFacingName,
        "Correct active experiment name"
      );
      Assert.equal(
        renderedBranchSlug,
        activeBranchSlug,
        "Correct active experiment branch slug"
      );
    }
  );
  await ExperimentAPI.manager.unenroll(recipe.slug);
  await BrowserTestUtils.withNewTab(
    { gBrowser, url: "about:studies", activeBranchSlug },
    async browser => {
      const [name, renderedBranchSlug] = await SpecialPowers.spawn(
        browser,
        [],
        async () => {
          await ContentTaskUtils.waitForCondition(
            () => content.document.querySelector(".nimbus.disabled"),
            "waiting for experiment to become disabled"
          );
          return [
            content.document.querySelector(".study-name").innerText,
            content.document.querySelector(".study-branch-slug").innerText,
          ];
        }
      );
      Assert.equal(
        name,
        recipe.userFacingName,
        "Correct disabled experiment name"
      );
      Assert.equal(
        renderedBranchSlug,
        activeBranchSlug,
        "Correct disabled experiment branch slug"
      );
    }
  );

  await NimbusTestUtils.assert.storeIsEmpty(ExperimentAPI.manager.store);
});

add_task(async function test_nimbus_about_studies_rollout() {
  let recipe = NimbusTestUtils.factories.recipe(
    "test_nimbus_about_studies_rollout"
  );
  let rollout = {
    ...recipe,
    branches: [recipe.branches[0]],
    isRollout: true,
  };
  await ExperimentAPI.manager.enroll(rollout, "test");
  await SpecialPowers.pushPrefEnv({ set: [["nimbus.debug", true]] });
  try {
    await BrowserTestUtils.withNewTab("about:studies", async browser => {
      await SpecialPowers.spawn(browser, [rollout.slug], async slug => {
        const doc = content.document;
        const active = await ContentTaskUtils.waitForCondition(
          () => doc.querySelector(".active-study-list .study"),
          "Waiting for the enrolled rollout"
        );
        is(active.dataset.studySlug, slug, "Debug mode shows the rollout");
        ok(
          !active.querySelector(".study-branch-slug"),
          "Rollouts have no branch label"
        );
        active.querySelector(".remove-button").click();

        const inactive = await ContentTaskUtils.waitForCondition(
          () => doc.querySelector(".inactive-study-list .study"),
          "Waiting for the removed rollout"
        );
        is(
          inactive.dataset.studySlug,
          slug,
          "The same rollout moved to the inactive list"
        );
        ok(
          !doc.querySelector(".active-study-list .study"),
          "No active study remains"
        );
        ok(
          !inactive.querySelector(".remove-button"),
          "The rollout cannot be removed twice"
        );
      });
    });
    await NimbusTestUtils.assert.storeIsEmpty(ExperimentAPI.manager.store);
  } finally {
    await SpecialPowers.popPrefEnv();
  }
});

add_task(async function test_forceEnroll() {
  let sandbox = sinon.createSandbox();

  // This simulates a succesful enrollment
  let stub = sandbox.stub(ExperimentAPI, "optInToExperiment");

  await BrowserTestUtils.withNewTab(
    {
      gBrowser,
      url: "about:studies?optin_collection=collection123&optin_branch=branch123&optin_slug=slug123",
    },
    async browser => {
      await SpecialPowers.spawn(browser, [], async () => {
        await ContentTaskUtils.waitForCondition(
          () => content.document.querySelector(".opt-in-box"),
          "Should show the opt in message"
        );

        Assert.equal(
          content.document
            .querySelector(".opt-in-box")
            .classList.contains("opt-in-error"),
          false,
          "should not have an error class since the enrollment was successful"
        );

        return true;
      });
    }
  );

  // Simulates a problem force enrolling
  stub.rejects(new Error("Testing error"));
  await BrowserTestUtils.withNewTab(
    {
      gBrowser,
      url: "about:studies?optin_collection=collection123&optin_branch=branch123&optin_slug=slug123",
    },
    async browser => {
      await SpecialPowers.spawn(browser, [], async () => {
        await ContentTaskUtils.waitForCondition(
          () => content.document.querySelector(".opt-in-box"),
          "Should show the opt in message"
        );

        Assert.ok(
          content.document
            .querySelector(".opt-in-box")
            .classList.contains("opt-in-error"),
          "should have an error class since the enrollment rejected"
        );

        Assert.equal(
          content.document.querySelector(".opt-in-box").textContent,
          "Testing error",
          "should render the error"
        );

        return true;
      });
    }
  );

  await NimbusTestUtils.assert.storeIsEmpty(ExperimentAPI.manager.store);
  sandbox.restore();
});

add_task(async function test_inactive_rollouts_not_under_completed_studies() {
  // Adds an active experiment and rollout
  const experiment = NimbusTestUtils.factories.recipe("my-testing-experiment");
  const rollout = NimbusTestUtils.factories.recipe("my-testing-rollout", {
    isRollout: true,
  });

  // Enrolls in the experiment and rollout
  await ExperimentAPI.manager.enroll(experiment, "test");
  await ExperimentAPI.manager.enroll(rollout, "test");

  await BrowserTestUtils.withNewTab(
    { gBrowser, url: "about:studies" },
    async browser => {
      const activeListItems = await SpecialPowers.spawn(
        browser,
        [],
        async () => {
          await ContentTaskUtils.waitForCondition(
            () => content.document.querySelector(".nimbus .remove-button"),
            "waiting for page to load"
          );
          return Array.from(
            content.document.querySelectorAll("ul.active-study-list li")
          ).map(el => el.dataset.studySlug);
        }
      );

      Assert.deepEqual(
        activeListItems,
        [experiment.slug],
        "Only the active experiment is listed outside debug mode"
      );
    }
  );

  // Unenrolls from the experiment and rollout
  await ExperimentAPI.manager.unenroll(experiment.slug);
  await ExperimentAPI.manager.unenroll(rollout.slug);

  await BrowserTestUtils.withNewTab(
    { gBrowser, url: "about:studies" },
    async browser => {
      const inactiveListItems = await SpecialPowers.spawn(
        browser,
        [],
        async () => {
          await ContentTaskUtils.waitForCondition(
            () => content.document.querySelector(".nimbus.disabled"),
            "waiting for the experiment to become disabled"
          );
          return Array.from(
            content.document.querySelectorAll("ul.inactive-study-list li")
          ).map(el => el.dataset.studySlug);
        }
      );

      Assert.deepEqual(
        inactiveListItems,
        [experiment.slug],
        "Only the inactive experiment is listed outside debug mode"
      );
    }
  );

  await SpecialPowers.pushPrefEnv({
    set: [["nimbus.debug", true]],
  });

  await BrowserTestUtils.withNewTab(
    { gBrowser, url: "about:studies" },
    async browser => {
      const inactiveListItems = await SpecialPowers.spawn(
        browser,
        [],
        async () => {
          await ContentTaskUtils.waitForCondition(
            () => content.document.querySelector(".nimbus.disabled"),
            "waiting for the experiment to become disabled"
          );
          return Array.from(
            content.document.querySelectorAll("ul.inactive-study-list li")
          ).map(el => el.dataset.studySlug);
        }
      );

      Assert.ok(
        inactiveListItems.includes(experiment.slug),
        "inactive list should include unenrolled experiment"
      );
      Assert.ok(
        inactiveListItems.includes(rollout.slug),
        "inactive list should include unenrolled rollout in debug"
      );
      Assert.equal(
        inactiveListItems.length,
        2,
        "should be 2 items in inactive list in debug"
      );
    }
  );

  await SpecialPowers.popPrefEnv();

  // Cleanup for multiple test runs
  await NimbusTestUtils.assert.storeIsEmpty(ExperimentAPI.manager.store);
});

add_task(async function testFirefoxLabs() {
  const study = NimbusTestUtils.factories.recipe("study");
  await ExperimentAPI.manager.enroll(study, "rs-loader");

  const optin = NimbusTestUtils.factories.recipe("optin", {
    isRollout: true,
    isFirefoxLabsOptIn: true,
    firefoxLabsTitle: "title",
    firefoxLabsDescription: "description",
    firefoxLabsGroup: "group",
    requiresRestart: false,
  });

  ExperimentAPI.manager.optIns.push({ source: "rs-loader", recipe: optin });

  const labs = await FirefoxLabs.create();
  await labs.enroll("optin", "control");

  await BrowserTestUtils.withNewTab(
    { gBrowser, url: "about:studies" },
    async browser => {
      const nimbusItems = await SpecialPowers.spawn(browser, [], async () => {
        await ContentTaskUtils.waitForCondition(
          () => content.document.querySelector(".nimbus .remove-button"),
          "waiting for page to load"
        );

        return Array.from(
          content.document.querySelectorAll(".nimbus"),
          el => el.dataset.studySlug
        );
      });

      Assert.deepEqual(
        nimbusItems,
        ["study"],
        "Firefox Labs opt-in not present"
      );
    }
  );

  await labs.unenroll("optin", "control");
  await ExperimentAPI.manager.unenroll("study");
  ExperimentAPI.manager.optIns.pop();

  Assert.deepEqual(ExperimentAPI.manager.optIns, []);

  await NimbusTestUtils.assert.storeIsEmpty(ExperimentAPI.manager.store);
});

add_task(async function test_study_text_and_live_unenrollment() {
  const recipe = NimbusTestUtils.factories.recipe("about-studies-live-removal");
  recipe.userFacingName = '<img src="invalid" onerror="throw new Error()">';
  recipe.userFacingDescription = "<script>throw new Error()</script>";
  await ExperimentAPI.manager.enroll(recipe, "test");
  try {
    await BrowserTestUtils.withNewTab("about:studies", async browser => {
      await SpecialPowers.spawn(browser, [recipe], async study => {
        const doc = content.document;
        const findStudy = () =>
          [...doc.querySelectorAll(".study")].find(
            item => item.dataset.studySlug === study.slug
          );
        await ContentTaskUtils.waitForCondition(() =>
          findStudy()?.querySelector(".remove-button")
        );
        const item = findStudy();
        is(
          item.querySelector(".study-name").textContent,
          study.userFacingName,
          "Study names are rendered as text"
        );
        is(
          item.querySelector(".study-description").textContent,
          study.userFacingDescription,
          "Descriptions are rendered as text"
        );
        ok(
          !item.querySelector("img, script"),
          "Study data does not create markup"
        );
        const remove = item.querySelector(".remove-button");
        remove.focus();
        remove.click();
        await ContentTaskUtils.waitForCondition(() =>
          findStudy()?.classList.contains("disabled")
        );
        const completed = findStudy();
        ok(
          !completed.querySelector(".remove-button"),
          "Completed studies cannot be removed again"
        );
        ok(
          completed.contains(doc.activeElement),
          "Focus stays with the study after it moves to completed studies"
        );
      });
      ok(
        !ExperimentAPI.manager.store.get(recipe.slug).active,
        "The page unenrolled the real experiment"
      );
    });
  } finally {
    if (ExperimentAPI.manager.store.get(recipe.slug)?.active) {
      await ExperimentAPI.manager.unenroll(recipe.slug);
    }
    await NimbusTestUtils.assert.storeIsEmpty(ExperimentAPI.manager.store);
  }
});
