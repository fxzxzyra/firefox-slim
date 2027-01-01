/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

/* This test checks that toolbar menus are in touchmode
 * when opened through a touch event. */

async function checkMenu(target, panelId) {
  // Widget panels are recreated on every open.
  for (let touch of [true, false]) {
    let shown = BrowserTestUtils.waitForEvent(
      window,
      "popupshown",
      true,
      event => event.target.id == panelId
    );
    if (touch) {
      EventUtils.synthesizeNativeTapAtCenter(target);
    } else {
      EventUtils.synthesizeMouseAtCenter(target, {});
    }
    let { target: panel } = await shown;
    try {
      is(
        panel.hasAttribute("touchmode"),
        touch,
        `${target.id} opens in ${touch ? "touch" : "mouse"} mode`
      );
    } finally {
      let hidden = BrowserTestUtils.waitForPopupEvent(panel, "hidden");
      panel.hidePopup();
      await hidden;
    }
  }
}

async function withHistoryButton(area, task) {
  let id = "history-panelmenu";
  let previous = CustomizableUI.getPlacementOfWidget(id);
  if (previous?.area == area) {
    await task();
    return;
  }
  try {
    CustomizableUI.addWidgetToArea(id, area);
    await task();
  } finally {
    if (previous) {
      CustomizableUI.addWidgetToArea(id, previous.area, previous.position);
    } else {
      CustomizableUI.removeWidgetFromArea(id);
    }
  }
}

add_task(async function test_main_menu_touch() {
  await checkMenu(
    document.getElementById("PanelUI-menu-button"),
    "appMenu-popup"
  );
});

add_task(async function test_page_action_panel_touch() {
  await BrowserTestUtils.withNewTab("https://example.com", async () => {
    // The page actions menu is normally hidden in wide windows.
    let button = BrowserPageActions.mainButtonNode;
    button.style.display = "flex";
    try {
      await checkMenu(button, "pageActionPanel");
    } finally {
      button.style.removeProperty("display");
    }
  });
});

add_task(async function test_customizationui_panel_touch() {
  await withHistoryButton(CustomizableUI.AREA_NAVBAR, () =>
    checkMenu(
      document.getElementById("history-panelmenu"),
      "customizationui-widget-panel"
    )
  );
});

add_task(async function test_overflow_panel_touch() {
  await withHistoryButton(CustomizableUI.AREA_FIXED_OVERFLOW_PANEL, () =>
    checkMenu(
      document.getElementById("nav-bar-overflow-button"),
      "widget-overflow"
    )
  );
});

add_task(async function test_list_all_tabs_touch() {
  await checkMenu(
    document.getElementById("alltabs-button"),
    "customizationui-widget-panel"
  );
});
