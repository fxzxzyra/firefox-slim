"use strict";

const { PromiseTestUtils } = ChromeUtils.importESModule(
  "resource://testing-common/PromiseTestUtils.sys.mjs"
);
PromiseTestUtils.allowMatchingRejectionsGlobally(
  /Message manager disconnected/
);

async function loadShortcutsView() {
  let win = await loadInitialView("extension");

  // Open the shortcuts view.
  let loaded = waitForViewLoad(win);
  await triggerPageOptionsAction(win, "manage-shortcuts");
  await loaded;

  return win;
}

add_task(async function testDuplicateShortcutsWarnings() {
  let duplicateCommands = {
    commandOne: {
      suggested_key: { default: "Shift+Alt+1" },
    },
    commandTwo: {
      description: "Command Two!",
      suggested_key: { default: "Shift+Alt+2" },
    },
  };
  let extension = ExtensionTestUtils.loadExtension({
    manifest: {
      commands: duplicateCommands,
      name: "Extension 1",
    },
    background() {
      browser.test.sendMessage("ready");
    },
    useAddonManager: "temporary",
  });

  await extension.startup();
  await extension.awaitMessage("ready");

  let extension2 = ExtensionTestUtils.loadExtension({
    manifest: {
      commands: {
        ...duplicateCommands,
        commandThree: {
          description: "Command Three!",
          suggested_key: { default: "Shift+Alt+3" },
        },
      },
      name: "Extension 2",
    },
    background() {
      browser.test.sendMessage("ready");
    },
    useAddonManager: "temporary",
  });

  await extension2.startup();
  await extension2.awaitMessage("ready");

  let win = await loadShortcutsView();
  let doc = win.document;

  const warnings = doc.querySelectorAll(
    "#duplicate-warning-messages moz-message-bar"
  );
  is(
    warnings.length,
    Object.keys(duplicateCommands).length,
    "There is one warning per duplicate shortcut"
  );

  const error = doc.querySelector(".error-message");
  for (const name of Object.keys(duplicateCommands)) {
    const inputs = doc.querySelectorAll(`input.shortcut-input[name="${name}"]`);
    is(inputs.length, 2, "Both extensions expose the command");
    for (const input of inputs) {
      ok(input.hasAttribute("warning"), "The conflicting input is marked");
      input.focus();
      is(error.style.visibility, "visible", "Focus shows the warning");
      is(
        error.getAttribute("type"),
        "warning",
        "Existing conflict is a warning"
      );

      EventUtils.synthesizeKey("A");
      is(error.getAttribute("type"), "error", "An unmodified key is invalid");
      input.blur();
      is(error.style.visibility, "hidden", "Blur hides the error");
    }
  }
  const unique = doc.querySelector('input.shortcut-input[name="commandThree"]');
  ok(!unique.hasAttribute("warning"), "The unique shortcut is not marked");

  await closeView(win);
  await extension.unload();
  await extension2.unload();
});

add_task(async function testDuplicateShortcutWithLinuxOverride() {
  const extension = ExtensionTestUtils.loadExtension({
    useAddonManager: "temporary",
    manifest: {
      name: "Extension 1",
      browser_specific_settings: {
        gecko: { id: "extension1@mochi.test" },
      },
      commands: {
        commandOne: {
          suggested_key: { default: "Ctrl+Shift+1" },
        },
        commandTwo: {
          suggested_key: {
            default: "Alt+Shift+2",
            linux: "Ctrl+Shift+2",
          },
        },
      },
    },
  });

  const extension2 = ExtensionTestUtils.loadExtension({
    useAddonManager: "temporary",
    manifest: {
      name: "Extension 2",
      browser_specific_settings: {
        gecko: { id: "extension2@mochi.test" },
      },
      commands: {
        anotherCommand: {},
      },
    },
  });

  await extension.startup();
  await extension2.startup();

  const win = await loadShortcutsView();
  const doc = win.document;
  const errorEl = doc.querySelector("addon-shortcuts .error-message");
  const input = doc.querySelector(
    'input.shortcut-input[name="anotherCommand"]'
  );
  for (const key of ["1", "2"]) {
    input.focus();
    EventUtils.synthesizeKey(key, { ctrlKey: true, shiftKey: true });
    ok(BrowserTestUtils.isVisible(errorEl), `Ctrl+Shift+${key} conflicts`);
    is(errorEl.getAttribute("type"), "error", "The conflict blocks assignment");
    is(input.getAttribute("shortcut"), "", "The command remains unassigned");
    input.blur();
    ok(BrowserTestUtils.isHidden(errorEl), "Blur clears the error");
  }

  // The Linux override frees the default shortcut for another command.
  input.focus();
  EventUtils.synthesizeKey("2", { altKey: true, shiftKey: true });
  is(input.getAttribute("shortcut"), "Alt+Shift+2", "Default shortcut is free");

  await closeView(win);
  await extension.unload();
  await extension2.unload();
});
