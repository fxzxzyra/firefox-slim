# Adding a Search Bar

The address bar's code also runs the search bar in the toolbar. This page
lists what a browser chrome search input needs, using the toolbar search
bar as its example. Most steps fail somewhere other than where the mistake
is, often by recording nothing rather than by throwing, so each step says what
you see when it is missing.

Each input has a *search access point* (SAP) name: `urlbar` or `searchbar`. The
name selects the input's providers and result groups, decides which shared
behaviors it gets, and appears in its telemetry.

## The Element

Subclass `UrlbarInputBase` and define your own custom element, as
{searchfox}`SearchbarInput.mjs <browser/components/urlbar/content/SearchbarInput.mjs>`
does for `<moz-searchbar>`. Put behavior that belongs to your element alone in
the base class's hooks (`sapInit`, `sapConnectedCallback`,
`sapDisconnectedCallback`, `initSapContextMenuItems`,
`handleEmptyValueNavigation`) rather than in `sapName` checks in the base.

Whatever creates the element has to set its `sap-name` attribute. Without it,
the parent controller can't be created and the input does nothing.

Behavior shared between inputs is keyed by SAP name rather than by class,
because most of it runs in providers in the parent process, which only see
`queryContext.sapName`. Decide which group the new input joins:

- A search field joins `UrlbarShared.SEARCHBAR_SAPS`. It then ignores
  `keyword.enabled`, shows recent searches from all engines, keeps form history
  when `browser.search.suggest.enabled` is off, and keeps its value after a
  result opens in a new tab or window.
- `UrlbarShared.navigationEnabled()` is true for every SAP name except
  `searchbar`. It gives the input URL heuristics and the address bar's
  placeholders, such as "Search or enter address".
- `UrlbarChildController.isCanonizeKeyboardEvent` skips canonization only when
  `sapName` is `searchbar`.
- Other checks for `sapName == "searchbar"`, such as the view hiding action
  labels, belong to the toolbar search bar alone.

Features that belong to the address bar, such as search terms persistence,
run only when `sapName` is `urlbar`, so a new input gets none of them.

## Hosting the Element

Host the input in a browser-window toolbar. The window imports its styles from
`browser-shared.css`; toolbar placement determines whether the results popover
may extend past the input. Engine icons use the search service's icon URLs.

## Registering the Search Access Point

Nothing checks that a SAP name is registered everywhere it needs to be, and the
`sap` keys in the metric definitions are `type: string`, so a half-registered
name records wrong or missing data without an error.

- **The name.** Keep the SAP name distinct from engagement labels such as
  `urlbar_newtab` and `urlbar_handoff`. The name ships in telemetry.
- **Providers.** Each entry in `localProviderModules` in
  `UrlbarProvidersManager.sys.mjs` lists its `supportedSAPs`. A new name starts
  with no providers, so its queries return no results.
- **Result groups.** `UrlbarPrefs.getResultGroups()` throws
  `Unknown SAP name` for a name its `switch` doesn't list.
- **Engagement telemetry.** `#searchSourceToSap` in `UrlbarParentController`
  needs a branch for the new input. Without one, an input in a tab falls through
  to the address bar's checks and records the wrong `sap`, such as
  `urlbar_newtab`. An input with no browser window throws instead; the error is
  logged as `Could not record engagement:`, and the engagement, abandonment and
  exposure events are lost.
- **Zero-prefix counters.** `urlbar.zeroprefix2.*` are labeled counters keyed
  by SAP name. An unlisted name counts into `__other__`.
- **Search counts.** `BrowserSearchTelemetry.recordSearch()` logs
  `Unknown source for search:` and records nothing for a source missing from
  `KNOWN_SEARCH_SOURCES`, and records without an action label for one missing
  from its `switch`. `browser.engagement.navigation.<source>` needs a metric for
  the new source; without one, the search cannot be recorded.
- **Metric documentation.** Add the name to every `sap` description in
  {searchfox}`browser/components/urlbar/metrics.yaml <browser/components/urlbar/metrics.yaml>`,
  to the `urlbar.zeroprefix2` labels there, to the enumerations in
  {searchfox}`browser/components/search/metrics.yaml <browser/components/search/metrics.yaml>`,
  and to the lists in {doc}`/browser/search/telemetry`.
- **Bounce events.** The parent tracks a bounce against the input's `<browser>`.
  Pass the input's pinned browser id to associate the event with the correct tab.
- **Data classification.** The revision needs the data classification tag that
  matches the `data_sensitivity` of the metrics it touches.
- **Checking it.** On a real profile, open `about:glean`, then perform an
  engagement and an abandonment in the new input, and confirm that each records
  with the new `sap`.

## Navigation and Focus

Decide where a picked result loads under modifiers, what focuses the input,
where focus goes when the view closes, and how the input reacts to tab changes.
Pin the browser id at engagement time so deferred navigation and bounce events
refer to the tab the user engaged in.

## Tests

Give the input its own test suite, with a manifest that sets the prefs it
needs. {doc}`testing` describes the shared test utilities, and how a test drives
the browser-window inputs.
