/* Any copyright is dedicated to the Public Domain.
 * http://creativecommons.org/publicdomain/zero/1.0/ */

"use strict";

const { ExperimentAPI } = ChromeUtils.importESModule(
  "resource://nimbus/ExperimentAPI.sys.mjs"
);
const { NimbusTestUtils } = ChromeUtils.importESModule(
  "resource://testing-common/NimbusTestUtils.sys.mjs"
);
const { RemoteSettings } = ChromeUtils.importESModule(
  "resource://services-settings/remote-settings.sys.mjs"
);
ChromeUtils.defineESModuleGetters(this, {
  sinon: "resource://testing-common/Sinon.sys.mjs",
});

add_task(async function test_nimbus_enrollments() {
  await ExperimentAPI.ready();
  for (const isRollout of [false, true]) {
    const branchSlug = isRollout ? "support-rollout" : "support-experiment";
    const cleanup = await NimbusTestUtils.enrollWithFeatureConfig(
      { featureId: "testFeature", value: { enabled: true } },
      { isRollout, branchSlug }
    );
    try {
      await BrowserTestUtils.withNewTab("about:support", async browser => {
        await SpecialPowers.spawn(
          browser,
          [isRollout, branchSlug],
          async (rollout, branch) => {
            const doc = content.document;
            const findBranch = id =>
              Array.from(doc.getElementById(id).rows).find(
                row => row.cells[1].textContent == branch
              );
            const experiments = "remote-experiments-tbody";
            const features = "remote-features-tbody";
            await ContentTaskUtils.waitForCondition(() =>
              findBranch(rollout ? features : experiments)
            );
            ok(
              !findBranch(rollout ? experiments : features),
              "Each enrollment appears only in its own category"
            );
            ok(
              doc.getElementById("profile-dir-box").textContent.trim(),
              "Application diagnostics include the profile directory"
            );
          }
        );
      });
    } finally {
      await cleanup();
    }
  }
});

add_task(async function test_sanitize_paths() {
  await BrowserTestUtils.withNewTab(
    { gBrowser, url: "about:support" },
    async function (browser) {
      let snapshot = {
        secretPath: "/home/user",
        "bool.pref.ending.with.path": true,
        nullValue: null,
        emptyString: "",
        object: {
          SOME_DIR: "/home/kit",
        },
        array: [{ myDirectory: "/home/kit" }],
      };
      snapshot = await SpecialPowers.spawn(
        browser,
        [snapshot],
        async function (aSnapshot) {
          content.sanitizeSnapshot(aSnapshot);
          return aSnapshot;
        }
      );
      Assert.strictEqual(snapshot["bool.pref.ending.with.path"], true);
      Assert.strictEqual(snapshot.nullValue, null);
      Assert.equal(snapshot.secretPath, "<non-empty string>");
      Assert.equal(snapshot.object.SOME_DIR, "<non-empty string>");
      Assert.equal(snapshot.array[0].myDirectory, "<non-empty string>");
      Assert.equal(snapshot.emptyString, "");
    }
  );
});

add_task(async function test_remote_settings() {
  const sandbox = sinon.createSandbox();
  try {
    sandbox.stub(RemoteSettings, "inspect").resolves({
      isSynchronizationBroken: false,
      lastCheck: 1715698289,
      localTimestamp: '"1715698176626"',
      history: {
        "settings-sync": [
          {
            status: "SUCCESS",
            datetime: "2024-05-14T14:49:36.626Z",
            infos: {},
          },
        ],
      },
    });

    await BrowserTestUtils.withNewTab(
      { gBrowser, url: "about:support" },
      async browser => {
        const localTimestamp = await SpecialPowers.spawn(
          browser,
          [],
          async () => {
            const sel = "#support-remote-settings-local-timestamp";
            await ContentTaskUtils.waitForCondition(
              () => content.document.querySelector(sel)?.innerText
            );
            return content.document.querySelector(sel).innerText;
          }
        );
        Assert.equal(
          localTimestamp,
          '"1715698176626"',
          "Rendered the local timestamp"
        );
      }
    );
  } finally {
    sandbox.restore();
  }
});
