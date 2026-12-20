/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

"use strict";
/**
 * Dispatches a page event to the privileged frame script for this tab.
 *
 * @param {string} action
 * @param {object} data
 */
function sendPageEvent(action, data) {
  const event = new CustomEvent("ShieldPageEvent", {
    bubbles: true,
    detail: { action, data },
  });
  document.dispatchEvent(event);
}

function readOptinParams() {
  let { searchParams } = new URL(location);
  return {
    slug: searchParams.get("optin_slug"),
    branch: searchParams.get("optin_branch"),
    collection: searchParams.get("optin_collection"),
    applyTargeting: !!searchParams.get("apply_targeting"),
  };
}

function element(tag, className, text) {
  const node = document.createElement(tag);
  if (className) {
    node.className = className;
  }
  if (text !== undefined) {
    node.textContent = text;
  }
  return node;
}

const state = {
  MessagingSystemList: null,
  ShieldLearnMoreHref: null,
  StudiesEnabled: null,
  ShieldTranslations: null,
};
let optInMessage = null;

function studyItem(study, translations) {
  const name = study.userFacingName || study.slug;
  const item = element(
    "li",
    "study nimbus" + (study.active ? "" : " disabled")
  );
  item.dataset.studySlug = study.slug;
  const details = element("div", "study-details");
  const header = element("div", "study-header");
  header.append(
    element("span", "study-name", name),
    element("span", "", "\u2022")
  );
  if (!study.isRollout) {
    header.append(
      element("span", "study-branch-slug", study.branch.slug),
      element("span", "", "\u2022")
    );
  }
  header.append(
    element(
      "span",
      "study-status",
      study.active ? translations.activeStatus : translations.completeStatus
    )
  );
  details.append(
    header,
    element(
      "div",
      "study-description",
      study.userFacingDescription || "Nimbus experiment."
    )
  );
  const actions = element("div", "study-actions");
  if (study.active) {
    const button = element("button", "remove-button");
    button.append(element("div", "button-box", translations.removeButton));
    button.addEventListener("click", () => {
      sendPageEvent("RemoveMessagingSystemExperiment", { slug: study.slug });
    });
    actions.append(button);
  }
  item.append(element("div", "study-icon", name.slice(0, 1)), details, actions);
  return item;
}

function render() {
  if (Object.values(state).some(value => value === null)) {
    return;
  }
  const translations = state.ShieldTranslations;
  const experiments = state.MessagingSystemList;
  const focusedStudy = document.activeElement.closest(".study");
  const focusedSlug = focusedStudy?.dataset.studySlug;
  const container = element("div", "about-studies-container main-content");
  const info = element("div", "info-box-content");
  const learnMore = element("a", "", translations.learnMore);
  learnMore.id = "shield-studies-learn-more";
  learnMore.href = state.ShieldLearnMoreHref;
  const preferences = element("button");
  preferences.id = "shield-studies-update-preferences";
  preferences.append(
    element("div", "button-box", translations.updateButtonUnix)
  );
  preferences.addEventListener("click", () => {
    sendPageEvent("NavigateToDataPreferences");
  });
  info.append(
    element(
      "span",
      "",
      state.StudiesEnabled
        ? translations.enabledList
        : translations.disabledList
    ),
    learnMore,
    preferences
  );
  const infoBox = element("div", "info-box");
  infoBox.append(info);
  container.append(infoBox);
  if (optInMessage) {
    container.append(
      element(
        "div",
        "opt-in-box" + (optInMessage.error ? " opt-in-error" : ""),
        optInMessage.message
      )
    );
  }
  if (!experiments.length) {
    container.append(element("p", "study-list-info", translations.noStudies));
  } else {
    const sorted = [...experiments].sort(
      (a, b) => new Date(b.lastSeen) - new Date(a.lastSeen)
    );
    for (const active of [true, false]) {
      const list = element(
        "ul",
        "study-list " + (active ? "active-study-list" : "inactive-study-list")
      );
      for (const study of sorted.filter(item => !!item.active === active)) {
        list.append(studyItem(study, translations));
      }
      container.append(
        element(
          "h2",
          "",
          active
            ? translations.activeStudiesList
            : translations.completedStudiesList
        ),
        list
      );
    }
  }
  document.title = translations.pageTitle;
  const focusedId = document.activeElement.id;
  document.getElementById("app").replaceChildren(container);
  if (focusedSlug) {
    const item = [...container.querySelectorAll(".study")].find(
      study => study.dataset.studySlug === focusedSlug
    );
    const target =
      item?.querySelector(".remove-button") ||
      item?.querySelector(".study-name");
    if (target) {
      if (target.localName !== "button") {
        target.tabIndex = -1;
      }
      target.focus();
    }
  } else if (focusedId) {
    document.getElementById(focusedId)?.focus();
  }
}

function initializeData() {
  for (const name of Object.keys(state)) {
    sendPageEvent(`GetRemoteValue:${name}`);
  }
}

for (const name of Object.keys(state)) {
  document.addEventListener(`ReceiveRemoteValue:${name}`, ({ detail }) => {
    state[name] = detail;
    render();
  });
}

const optinParams = readOptinParams();
if (optinParams.branch && optinParams.slug) {
  document.addEventListener(
    "ReceiveRemoteValue:OptInMessage",
    ({ detail }) => {
      optInMessage = detail;
      initializeData();
    },
    { once: true }
  );
  sendPageEvent("ExperimentOptIn", optinParams);
} else {
  initializeData();
}
