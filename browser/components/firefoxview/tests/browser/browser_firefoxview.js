/* Any copyright is dedicated to the Public Domain.
 * http://creativecommons.org/publicdomain/zero/1.0/ */

add_task(async function about_firefoxview_smoke_test() {
  await withFirefoxView({}, async browser => {
    const { document } = browser.contentWindow;

    // sanity check the important regions exist on this page
    ok(document.querySelector("moz-page-nav"), "moz-page-nav element exists");
    ok(document.querySelector("named-deck"), "named-deck element exists");
  });
});

add_task(async function test_aria_roles() {
  await withFirefoxView({}, async browser => {
    const { document } = browser.contentWindow;
    is(document.location.href, "about:views");

    is(
      document.querySelector("main").getAttribute("role"),
      "application",
      "The main element has role='application'"
    );
    // Purge session history to ensure recently closed empty state is shown
    Services.obs.notifyObservers(null, "browser:purge-session-history");
    let recentlyClosedComponent = document.querySelector(
      "view-recentlyclosed[slot=recentlyclosed]"
    );
    const recentlyClosedEmptyState = await TestUtils.waitForCondition(
      () => recentlyClosedComponent.emptyState
    );
    await recentlyClosedEmptyState.updateComplete;
    const root = SpecialPowers.wrap(
      recentlyClosedEmptyState
    ).openOrClosedShadowRoot;
    const recentlyClosedCard = root.querySelector("card-container");
    const heading = root.getElementById(
      recentlyClosedCard.getAttribute("aria-labelledby")
    );
    const description = root.getElementById(
      recentlyClosedCard.getAttribute("aria-describedby")
    );
    ok(heading?.matches("h2:not([hidden])"), "The group has a visible heading");
    const historyLink = await TestUtils.waitForCondition(() =>
      description?.querySelector('a[href="about:views#history"]')
    );
    is(
      recentlyClosedCard.getAttribute("role"),
      "group",
      "The recently closed empty state container has the expected 'role' attribute."
    );

    // Test keyboard navigation from card-container summary
    // elements to links/buttons in empty states
    recentlyClosedComponent.cardEl.summaryEl.focus();
    ok(
      recentlyClosedComponent.cardEl.summaryEl.matches(":focus"),
      "Focus should be on the summary element within the recently closed card-container"
    );
    EventUtils.synthesizeKey("KEY_Tab");
    is(
      root.activeElement,
      historyLink,
      "Focus should be on the link within the recently closed empty state"
    );
  });
});
