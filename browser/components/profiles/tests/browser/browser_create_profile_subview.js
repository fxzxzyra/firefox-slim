/* Any copyright is dedicated to the Public Domain.
   https://creativecommons.org/publicdomain/zero/1.0/ */

"use strict";

const { sinon } = ChromeUtils.importESModule(
  "resource://testing-common/Sinon.sys.mjs"
);

add_setup(async () => {
  await initGroupDatabase();
  Assert.ok(
    SelectableProfileService.currentProfile,
    "Should have a profile now"
  );
  sinon.stub(SelectableProfileService, "execProcess");
  registerCleanupFunction(() => sinon.restore());
});

function stubCreateProfileState(sandbox) {
  sandbox.stub(SelectableProfileService, "isEnabled").get(() => true);
  sandbox.stub(SelectableProfileService, "initialized").get(() => true);
  sandbox.stub(SelectableProfileService, "getAllProfiles").resolves([]);
}

async function openCreateProfileSubview() {
  const shown = BrowserTestUtils.waitForEvent(PanelUI.panel, "ViewShown");
  PanelUI.show();
  await shown;
  const createButton = document.getElementById("appMenu-create-profile-button");
  await TestUtils.waitForCondition(() =>
    BrowserTestUtils.isVisible(createButton)
  );
  const subview = PanelMultiView.getViewNode(
    document,
    "PanelUI-create-profile"
  );
  const subviewShown = BrowserTestUtils.waitForEvent(subview, "ViewShown");
  EventUtils.synthesizeMouseAtCenter(createButton, {});
  await subviewShown;
}

async function closeCreateProfileSubview() {
  const hidden = BrowserTestUtils.waitForEvent(PanelUI.panel, "popuphidden");
  PanelUI.hide();
  await hidden;
}

add_task(async function test_create_profile_subview() {
  const sandbox = sinon.createSandbox();
  stubCreateProfileState(sandbox);
  await openCreateProfileSubview();

  for (const id of [
    "PanelUI-create-profile-illustration",
    "PanelUI-create-profile-heading",
    "PanelUI-create-profile-description",
    "PanelUI-create-profile-confirm-button",
    "PanelUI-create-profile-copy-button",
    "PanelUI-create-profile-manage-button",
  ]) {
    Assert.ok(
      BrowserTestUtils.isVisible(PanelMultiView.getViewNode(document, id)),
      `${id} is visible in the create profile subview`
    );
  }

  let manageButton = PanelMultiView.getViewNode(
    document,
    "PanelUI-create-profile-manage-button"
  );
  Assert.ok(
    manageButton.classList.contains("panel-subview-footer-button"),
    "The manage profiles button should be a footer button"
  );

  await closeCreateProfileSubview();
  sandbox.restore();
});

add_task(async function test_create_profile_actions() {
  const sandbox = sinon.createSandbox();
  stubCreateProfileState(sandbox);
  let createNewProfileStub = sandbox.stub(gProfiles, "createNewProfile");
  let copyProfileStub = sandbox.stub(gProfiles, "copyProfile");
  let manageProfilesStub = sandbox.stub(gProfiles, "manageProfiles");

  for (let { id, stub, name } of [
    {
      id: "PanelUI-create-profile-copy-button",
      stub: copyProfileStub,
      name: "copyProfile",
    },
    {
      id: "PanelUI-create-profile-manage-button",
      stub: manageProfilesStub,
      name: "manageProfiles",
    },
    {
      id: "PanelUI-create-profile-confirm-button",
      stub: createNewProfileStub,
      name: "createNewProfile",
    },
  ]) {
    await openCreateProfileSubview();

    let button = PanelMultiView.getViewNode(document, id);
    let hidden = BrowserTestUtils.waitForEvent(document, "popuphidden", true);
    if (button.localName === "moz-button") {
      button.click();
    } else {
      EventUtils.synthesizeMouseAtCenter(button, {});
    }
    await TestUtils.waitForCondition(
      () => stub.called,
      `Clicking ${id} should call ${name}`
    );
    await hidden;
  }

  sandbox.restore();
});

add_task(async function test_create_profile_learn_more() {
  const sandbox = sinon.createSandbox();
  stubCreateProfileState(sandbox);
  let openLinkStub = sandbox.stub(URILoadingHelper, "openTrustedLinkIn");

  await openCreateProfileSubview();

  let separator = PanelMultiView.getViewNode(
    document,
    "PanelUI-create-profile-footer-separator"
  );
  let learnMoreButton = PanelMultiView.getViewNode(
    document,
    "PanelUI-create-profile-learn-more-button"
  );
  let copyButton = PanelMultiView.getViewNode(
    document,
    "PanelUI-create-profile-copy-button"
  );

  Assert.ok(
    BrowserTestUtils.isVisible(learnMoreButton),
    "The learn more button should be visible"
  );
  // The learn more button sits between the footer separator and the copy button.
  Assert.strictEqual(
    separator.compareDocumentPosition(learnMoreButton),
    4,
    "The learn more button should follow the footer separator"
  );
  Assert.strictEqual(
    learnMoreButton.compareDocumentPosition(copyButton),
    4,
    "The copy profile button should follow the learn more button"
  );

  let hidden = BrowserTestUtils.waitForEvent(document, "popuphidden", true);
  EventUtils.synthesizeMouseAtCenter(learnMoreButton, {});
  await TestUtils.waitForCondition(
    () => openLinkStub.called,
    "Clicking the learn more button should open a link"
  );
  await hidden;

  Assert.equal(
    openLinkStub.firstCall.args[1],
    "https://support.mozilla.org/kb/profile-management",
    "Should open the profiles support article"
  );
  Assert.equal(
    openLinkStub.firstCall.args[2],
    "tab",
    "Should open the article in a new tab"
  );

  sandbox.restore();
});
