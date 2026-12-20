/* Any copyright is dedicated to the Public Domain.
 * http://creativecommons.org/publicdomain/zero/1.0/ */

"use strict";

async function registerUrlbarTestStrings() {
  const registry = L10nRegistry.getInstance();
  const resource = "urlbar-test.ftl";
  const source = L10nFileSource.createMock(
    "urlbar-test",
    "app",
    Services.locale.appLocales,
    "/localization/{locale}/",
    Services.locale.appLocales.map(locale => ({
      path: `/localization/${locale}/${resource}`,
      source: `urlbar-test-confirm = Okay, Got It
urlbar-test-menu-feedback = Send feedback
urlbar-test-menu-dismiss = Dismiss
urlbar-test-dismissal-one = This suggestion was dismissed.
urlbar-test-dismissal-all = These suggestions were dismissed.
urlbar-test-learn-more = Description. <a data-l10n-name="learn-more-link">Learn more</a>`,
    }))
  );
  registry.registerSources([source]);
  document.l10n.addResourceIds([resource]);
  registerCleanupFunction(() => {
    document.l10n.removeResourceIds([resource]);
    registry.removeSources([source.name]);
  });
  await document.l10n.formatValues([{ id: "urlbar-test-learn-more" }]);
}
