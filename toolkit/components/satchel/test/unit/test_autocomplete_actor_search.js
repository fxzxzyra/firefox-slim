/* Any copyright is dedicated to the Public Domain.
 * https://creativecommons.org/publicdomain/zero/1.0/ */

const { AutoCompleteChild } = ChromeUtils.importESModule(
  "moz-src:///toolkit/actors/AutoCompleteChild.sys.mjs"
);
const { AutoCompleteParent } = ChromeUtils.importESModule(
  "moz-src:///toolkit/actors/AutoCompleteParent.sys.mjs"
);
const { FormHistoryChild } = ChromeUtils.importESModule(
  "resource://gre/actors/FormHistoryChild.sys.mjs"
);

const { FormHistoryParent } = ChromeUtils.importESModule(
  "resource://gre/actors/FormHistoryParent.sys.mjs"
);

function searchFixture({ shouldSearch = true, query = async () => null } = {}) {
  const options = {
    inputName: "field",
    isWebAuthn: true,
    hasBeenTypePassword: false,
  };
  const localSuggestions = [{ value: "local-option" }];
  const formHistory = {
    shouldSearchForAutoComplete() {
      return shouldSearch;
    },
    getAutoCompleteSearchOption() {
      return options;
    },
    searchResultToAutoCompleteResult(searchString, input, records) {
      return { searchString, records, localSuggestions };
    },
  };
  const input = {
    documentGlobal: {
      windowGlobalChild: {
        getActor(name) {
          Assert.equal(name, "FormHistory");
          return formHistory;
        },
      },
    },
  };
  const child = new AutoCompleteChild();
  child.sendQuery = query;
  const completions = [];
  const listener = {
    onSearchCompletion(result) {
      completions.push(result);
    },
  };
  return { child, input, options, localSuggestions, completions, listener };
}

add_task(
  async function parent_query_preserves_records_and_credential_metadata() {
    const records = {
      formHistoryEntries: [{ text: "stored-value" }],
      externalEntries: [
        { fillMessageName: "FormHistory:PromptForAuthenticator" },
      ],
    };
    class SearchParent extends AutoCompleteParent {
      get browsingContext() {
        return this.context;
      }
    }
    const parent = new SearchParent();
    let calls = 0;
    const fixture = searchFixture({
      query: (name, data) => parent.receiveMessage({ name, data }),
    });
    parent.context = {
      top: { embedderElement: { autoCompletePopup: {} } },
      currentWindowGlobal: {
        getActor(name) {
          Assert.equal(name, "FormHistory");
          return {
            async searchAutoCompleteEntries(searchString, options) {
              calls++;
              Assert.equal(searchString, "query");
              Assert.deepEqual(options, fixture.options);
              return records;
            },
          };
        },
      },
    };
    await fixture.child.startSearch("query", fixture.input, fixture.listener);
    Assert.equal(calls, 1);
    Assert.equal(fixture.completions.length, 1);
    Assert.deepEqual(fixture.completions[0].records, records);
  }
);

add_task(async function incremental_search_is_scoped_to_the_field() {
  const parent = new FormHistoryParent();
  const entries = [
    { fieldname: "actor-city", value: "Paris" },
    { fieldname: "actor-name", value: "Parsons" },
  ];
  await FormHistory.update(entries.map(entry => ({ ...entry, op: "add" })));
  try {
    async function matches(inputName, query) {
      const { formHistoryEntries } = await parent.searchAutoCompleteEntries(
        query,
        { inputName }
      );
      return formHistoryEntries.map(entry => entry.text);
    }
    Assert.deepEqual(await matches("actor-city", "pa"), ["Paris"]);
    Assert.deepEqual(await matches("actor-city", "par"), ["Paris"]);
    Assert.deepEqual(await matches("actor-name", "par"), ["Parsons"]);
    Assert.deepEqual(await matches("actor-name", "pari"), []);
  } finally {
    await FormHistory.update(
      entries.map(entry => ({ ...entry, op: "remove" }))
    );
  }
});

add_task(async function local_results_do_not_require_a_parent_query() {
  const fixture = searchFixture({
    shouldSearch: false,
    query() {
      throw new Error("unexpected parent query");
    },
  });
  await fixture.child.startSearch("query", fixture.input, fixture.listener);
  Assert.equal(fixture.completions.length, 1);
  Assert.equal(fixture.completions[0].records, undefined);
  Assert.deepEqual(
    fixture.completions[0].localSuggestions,
    fixture.localSuggestions
  );
});

add_task(async function query_failure_keeps_local_results_available() {
  const fixture = searchFixture({
    query: () => Promise.reject(new Error("parent unavailable")),
  });
  await fixture.child.startSearch("query", fixture.input, fixture.listener);
  Assert.equal(fixture.completions.length, 1);
  Assert.equal(fixture.completions[0].records, null);
  Assert.deepEqual(
    fixture.completions[0].localSuggestions,
    fixture.localSuggestions
  );
});

add_task(async function canceled_reply_cannot_replace_a_new_search() {
  let resolve;
  const fixture = searchFixture({
    query: () => new Promise(done => (resolve = done)),
  });
  const pending = fixture.child.startSearch(
    "old",
    fixture.input,
    fixture.listener
  );
  fixture.child.stopSearch();
  fixture.child.sendQuery = async () => ({ formHistoryEntries: [] });
  await fixture.child.startSearch("new", fixture.input, fixture.listener);
  resolve({ formHistoryEntries: [{ text: "stale" }] });
  await pending;
  Assert.equal(fixture.completions.length, 1);
  Assert.equal(fixture.completions[0].searchString, "new");
});

add_task(async function canceled_failure_does_not_deliver_local_results() {
  let reject;
  const fixture = searchFixture({
    query: () => new Promise((_, failure) => (reject = failure)),
  });
  const pending = fixture.child.startSearch(
    "query",
    fixture.input,
    fixture.listener
  );
  fixture.child.stopSearch();
  reject(new Error("late failure"));
  await pending;
  Assert.equal(fixture.completions.length, 0);
});

add_task(async function result_updates_preserve_selection_delivery() {
  class PopupParent extends AutoCompleteParent {
    get browsingContext() {
      return {
        top: { embedderElement: { autoCompletePopup: {} } },
        currentWindowGlobal: { getActor: () => ({}) },
      };
    }
  }
  const parent = new PopupParent();
  const messages = [];
  let invalidations = 0;
  parent.openedPopup = {
    selectedIndex: 1,
    invalidate() {
      invalidations++;
    },
  };
  parent.sendAsyncMessage = (name, data) => messages.push({ name, data });
  await parent.receiveMessage({
    name: "AutoComplete:Invalidate",
    data: {
      results: [
        { style: "fromhistory", value: "saved", comment: "{}" },
        {
          style: "generic",
          comment: JSON.stringify({
            fillMessageName: "FormHistory:PromptForAuthenticator",
          }),
        },
      ],
    },
  });
  parent.handleEnter(true);
  Assert.equal(invalidations, 1);
  Assert.deepEqual(messages, [
    {
      name: "AutoComplete:HandleEnter",
      data: { selectedIndex: 1, isPopupSelection: true },
    },
  ]);
});

add_task(async function failed_query_uses_the_retained_datalist_converter() {
  const formHistory = new FormHistoryChild();
  const input = {
    name: "field",
    type: "text",
    value: "local",
    maxLength: -1,
    hasBeenTypePassword: false,
    getAutocompleteInfo: () => ({ credentialType: "webauthn" }),
    list: { options: [{ value: "local-option" }] },
    documentGlobal: {
      windowGlobalChild: {
        getActor(name) {
          Assert.equal(name, "FormHistory");
          return formHistory;
        },
      },
    },
  };
  const child = new AutoCompleteChild();
  child.sendQuery = () => Promise.reject(new Error("parent unavailable"));
  let result;
  await child.startSearch("local", input, {
    onSearchCompletion(value) {
      result = value;
    },
  });
  Assert.equal(result.matchCount, 1);
  Assert.equal(result.getValueAt(0), "local-option");
});

function popupFixture({ onSelected = () => {} } = {}) {
  const listeners = new Map();
  const popup = {
    style: {},
    maxRows: 6,
    selectedIndex: -1,
    attributes: new Map(),
    setAttribute(name, value) {
      this.attributes.set(name, value);
    },
    addEventListener(name, listener) {
      listeners.set(name, listener);
    },
    removeEventListener(name) {
      listeners.delete(name);
    },
    openPopupAtScreenRect(...args) {
      this.openArguments = args;
      listeners.get("popupshowing").handleEvent({
        type: "popupshowing",
        target: this,
      });
    },
    invalidate() {},
    adjustHeight() {},
    hidePopup() {
      listeners.get("popuphidden").handleEvent({
        type: "popuphidden",
        target: this,
      });
    },
  };
  const browser = {
    autoCompletePopup: popup,
    getTabBrowser: () => null,
    constrainPopup() {},
  };
  class PopupParent extends AutoCompleteParent {
    get browsingContext() {
      return {
        canOpenModalPicker: true,
        top: { embedderElement: browser },
        currentWindowGlobal: {
          getActor(name) {
            Assert.equal(name, "FormHistory");
            return { onAutoCompleteEntrySelected: onSelected };
          },
        },
      };
    }
  }
  const parent = new PopupParent();
  const messages = [];
  parent.sendAsyncMessage = (name, data) => messages.push({ name, data });
  return {
    parent,
    popup,
    messages,
    open(results) {
      parent.showPopupWithResults({
        results,
        rect: { left: 10, top: 20, width: 200, height: 30 },
        dir: "ltr",
        isDarkBackground: false,
        selectedIndex: 0,
      });
    },
  };
}

add_setup(function () {
  Services.fog.initializeFOG();
});

add_task(function popup_closes_after_results_shrink() {
  const fixture = popupFixture();
  const child = new AutoCompleteChild();
  fixture.parent.sendAsyncMessage = (name, data) =>
    child.receiveMessage({ name, data });
  const first = { value: "first", style: "", comment: "" };
  try {
    fixture.open([first, { ...first, value: "second" }]);
    Assert.ok(child.popupOpen);
    fixture.popup.selectedIndex = 1;
    fixture.parent.invalidate([first]);
    fixture.parent.closePopup();
    Assert.ok(!child.popupOpen);
    Assert.equal(fixture.parent.openedPopup, null);

    fixture.open([first]);
    Assert.ok(child.popupOpen);
  } finally {
    fixture.parent.closePopup();
  }
});

add_task(async function history_popup_records_its_open_and_close_flow() {
  Services.fog.testResetFOG();
  const fixture = popupFixture();
  try {
    fixture.open([
      { style: "fromhistory", value: "saved", comment: "plain comment" },
    ]);
    const shown = Glean.autocomplete.dropdownShown.testGetValue();
    Assert.equal(shown.length, 1);
    Assert.equal(shown[0].extra.record_type, "formhistory");
    Assert.ok(shown[0].extra.flow_id);
    fixture.parent.closePopup();
    const closed = Glean.autocomplete.dropdownClosed.testGetValue();
    Assert.equal(closed.length, 1);
    Assert.equal(closed[0].extra.record_type, "formhistory");
    Assert.equal(closed[0].extra.flow_id, shown[0].extra.flow_id);
    Assert.equal(closed[0].extra.close_reason, "dismissed");
    Assert.equal(fixture.parent.openedPopup, null);
  } finally {
    fixture.parent.closePopup();
  }
});

add_task(async function local_popup_content_preserves_normal_interaction() {
  Services.fog.testResetFOG();
  const calls = [];
  const fixture = popupFixture({ onSelected: (...args) => calls.push(args) });
  const action = {
    fillMessageName: "FormHistory:PromptForAuthenticator",
    fillMessageData: { selection: { credentialId: "credential" } },
  };
  try {
    fixture.open([
      { style: "", value: "local", comment: "plain text" },
      { style: "generic", value: "passkey", comment: JSON.stringify(action) },
    ]);
    Assert.equal(fixture.popup.maxRows, 6);
    Assert.equal(fixture.popup.mInput.maxRows, undefined);
    Assert.deepEqual(fixture.popup.openArguments, [
      "after_start",
      10,
      20,
      200,
      30,
      false,
      false,
    ]);
    fixture.parent.handleEnter(true);
    Assert.deepEqual(fixture.messages.at(-1), {
      name: "AutoComplete:HandleEnter",
      data: { selectedIndex: 0, isPopupSelection: true },
    });
    fixture.parent.selectAutoCompleteEntry();
    Assert.deepEqual(calls, []);
    fixture.popup.selectedIndex = 1;
    fixture.parent.selectAutoCompleteEntry();
    Assert.deepEqual(calls, [[action.fillMessageName, action.fillMessageData]]);
    fixture.parent.closePopup();
    Assert.equal(Glean.autocomplete.dropdownShown.testGetValue(), undefined);
    Assert.equal(Glean.autocomplete.dropdownClosed.testGetValue(), undefined);
    Assert.equal(fixture.parent.openedPopup, null);
  } finally {
    fixture.parent.closePopup();
  }
});

add_task(async function deleting_history_preserves_the_current_popup_flow() {
  Services.fog.testResetFOG();
  const removal = { inputName: "field", value: "saved", guid: "entry-guid" };
  const calls = [];
  const fixture = popupFixture({
    onSelected(...args) {
      calls.push(args);
    },
  });
  const result = {
    style: "fromhistory",
    value: "saved",
    comment: JSON.stringify({
      secondaryAction: {
        type: "delete",
        fillMessageName: "FormHistory:RemoveEntry",
        fillMessageData: removal,
      },
    }),
  };
  try {
    fixture.open([result]);
    const [shown] = Glean.autocomplete.dropdownShown.testGetValue();
    fixture.parent.selectAutoCompleteEntry(true);
    Assert.deepEqual(calls, [["FormHistory:RemoveEntry", removal]]);
    const [interaction] = Glean.autocomplete.recordInteraction.testGetValue();
    Assert.equal(interaction.extra.interaction_type, "delete");
    Assert.equal(interaction.extra.flow_id, shown.extra.flow_id);
    fixture.parent.invalidate([]);
    const [closed] = Glean.autocomplete.dropdownClosed.testGetValue();
    Assert.equal(closed.extra.close_reason, "dismissed");
    Assert.equal(closed.extra.flow_id, shown.extra.flow_id);
    fixture.open([result]);
    const events = Glean.autocomplete.dropdownShown.testGetValue();
    Assert.equal(events.length, 2);
    Assert.notEqual(events[1].extra.flow_id, shown.extra.flow_id);
  } finally {
    fixture.parent.closePopup();
  }
});

add_task(function insecure_password_fields_keep_their_security_warning() {
  const cases = [
    { name: "secure page", secure: true, expected: false },
    { name: "HTTP page", secure: false, expected: true },
    {
      name: "HTTP submission",
      secure: true,
      action: "http://example.com/",
      expected: true,
    },
    {
      name: "HTTPS submission",
      secure: true,
      action: "https://example.com/",
      expected: false,
    },
    {
      name: "loopback submission",
      secure: true,
      action: "http://127.0.0.1/",
      expected: false,
    },
    { name: "ordinary input", secure: false, password: false, expected: false },
    {
      name: "local device",
      secure: false,
      source: "http://192.168.1.1/",
      topLocal: true,
      expected: false,
    },
    {
      name: "local device without exemption",
      secure: false,
      source: "http://192.168.1.1/",
      topLocal: true,
      ignoreLocal: false,
      expected: true,
    },
    {
      name: "local frame in public page",
      secure: false,
      source: "http://192.168.1.1/",
      topLocal: false,
      expected: true,
    },
    {
      name: "local submission",
      secure: false,
      source: "http://192.168.1.1/",
      topLocal: true,
      action: "http://192.168.1.2/",
      expected: false,
    },
    {
      name: "local page submitting publicly",
      secure: false,
      source: "http://192.168.1.1/",
      topLocal: true,
      action: "http://example.com/",
      expected: true,
    },
  ];
  const actor = new FormHistoryChild();
  Services.prefs.setBoolPref("browser.formfill.enable", false);
  try {
    for (const test of cases) {
      Services.prefs.setBoolPref(
        "security.insecure_field_warning.ignore_local_ip_address",
        test.ignoreLocal ?? true
      );
      const input = {
        name: "password",
        type: test.password === false ? "text" : "password",
        value: "user-password",
        hasBeenTypePassword: test.password !== false,
        autocomplete: "off",
        maxLength: -1,
        nodePrincipal: Services.scriptSecurityManager.createContentPrincipal(
          Services.io.newURI(test.source || "https://example.com/"),
          {}
        ),
        documentGlobal: {
          isSecureContext: test.secure,
          windowGlobalChild: {
            windowContext: { topWindowContext: { isLocalIP: !!test.topLocal } },
          },
        },
        form: test.action ? { action: test.action } : null,
      };
      if (input.hasBeenTypePassword) {
        Assert.ok(actor.shouldSearchForAutoComplete(input), test.name);
      }
      const result = actor.searchResultToAutoCompleteResult("", input, null);
      Assert.equal(result.matchCount, test.expected ? 1 : 0, test.name);
      if (test.expected) {
        Assert.equal(result.getStyleAt(0), "insecureWarning");
        Assert.equal(result.getFinalCompleteValueAt(0), "");
        Assert.ok(!result.isRemovableAt(0));
      }
      Assert.equal(input.value, "user-password");
    }
  } finally {
    Services.prefs.clearUserPref("browser.formfill.enable");
    Services.prefs.clearUserPref(
      "security.insecure_field_warning.ignore_local_ip_address"
    );
  }
});
