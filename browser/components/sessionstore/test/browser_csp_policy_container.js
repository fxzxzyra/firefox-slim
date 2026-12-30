"use strict";

// We use about:blank because CSP_ShouldURIInheritCSP requires the URL to be
// about:blank, about:srcdoc, or be a blob, filesystem, data, or javascript
// scheme. Top-level data: URI navigation is always blocked.
const URL = "about:blank";

const CSP_JSON = `{"csp-policies":[{"default-src":["'self'"],"report-only":false}]}`;

const POLICY_CONTAINER_SERIALIZED =
  "ydqGXsPXSqGicQ9XHwE8MAAAAAAAAAAAwAAAAAAAAEYAAAABAQnZ7Rrl1EAEv+Anzrkj2awdYyAIbJdIrqUcFuLaoPT2Ad6UctCANBHTk5kAEEug/UCSBzpUbXhPMJE6uHGBMgjGAAAAAv////8AAAG7AQAAACpodHRwczovL2IuY29tcGFzcy1kZW1vLmNvbS9jc3BfcGxheWdyb3VuZC8AAAAAAAAABQAAAAgAAAASAAAACP////8AAAAI/////wAAAAgAAAASAAAAGgAAABAAAAAaAAAAEAAAABoAAAAQAAAAKgAAAAAAAAAq/////wAAAAD/////AAAAGv////8AAAAa/////wEAAAAAAAAAAAA4eyIxIjp7IjAiOiJodHRwczovL2IuY29tcGFzcy1kZW1vLmNvbS9jc3BfcGxheWdyb3VuZC8ifX0AAAABAAAAEgBkAGUAZgBhAHUAbAB0AC0AcwByAGMAIAAnAHMAZQBsAGYAJwAAAAFIEv8yG/9CO5f8QKVpba0iSBL/Mhv/QjuX/EClaW2tIgAAAAEAAA==";

add_task(async function test_restore_policy_container() {
  const state = {
    entries: [{ url: URL, policyContainer: POLICY_CONTAINER_SERIALIZED }],
  };

  // Open a tab at a non-about:blank URL first. If the tab is already at
  // about:blank, setTabState with url=about:blank won't trigger a real
  // cross-document navigation, so the CSP from the session history entry
  // would never be applied to the document's policyContainer.
  const tab = BrowserTestUtils.addTab(gBrowser, "about:robots");
  await promiseBrowserLoaded(tab.linkedBrowser, true, "about:robots");

  const restored = promiseTabRestored(tab);
  ss.setTabState(tab, JSON.stringify(state));
  await restored;

  is(
    tab.linkedBrowser.policyContainer.csp.toJSON(),
    CSP_JSON,
    "The restored document inherits the saved content security policy"
  );
  BrowserTestUtils.removeTab(tab);
});
