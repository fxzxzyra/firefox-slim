# Utilities

The browser-window inputs, view and providers share constants and utility
modules. Use `UrlbarShared` for common result and query helpers, `UrlbarUtils`
for search-service and Places operations, and `UrlbarContentUtils` for browser
services used by input and view code.

## {searchfox}`UrlbarPrefs.sys.mjs <browser/components/urlbar/UrlbarPrefs.sys.mjs>`

Implements a Map-like storage or urlbar related preferences. The values are kept
up-to-date.

```JavaScript
import { UrlbarPrefs } from "moz-src:///browser/components/urlbar/UrlbarPrefs.sys.mjs";

// Always use browser.urlbar. relative branch, except for the preferences in
// PREF_OTHER_DEFAULTS.
UrlbarPrefs.get("delay"); // Gets value of browser.urlbar.delay.
```

:::{note}
Newly added preferences should always be properly documented in UrlbarPrefs.
:::

## {searchfox}`UrlbarContentPrefs.mjs <browser/components/urlbar/content/UrlbarContentPrefs.mjs>`

The input and view import this module to obtain the system-global
`UrlbarPrefs` singleton.

```JavaScript
import UrlbarPrefs from "chrome://browser/content/urlbar/UrlbarContentPrefs.mjs";

UrlbarPrefs.get("delay"); // Gets value of browser.urlbar.delay.
```

## {searchfox}`UrlbarUtils.sys.mjs <browser/components/urlbar/UrlbarUtils.sys.mjs>`

Includes helpers that need privileged code, such as the search service, Places
or form history. It is a system module, so a content realm can't import it.

```JavaScript
import { UrlbarUtils } from "moz-src:///browser/components/urlbar/UrlbarUtils.sys.mjs";
```

## {searchfox}`UrlbarShared.mjs <browser/components/urlbar/content/UrlbarShared.mjs>`

Holds constants shared across the components, such as the
[result types and sources](overview.md#urlbarresult), and query and DOM helpers.
It is imported by both system modules and browser-window modules. Its state,
including loggers, is per importing realm.

```JavaScript
import { UrlbarShared } from "chrome://browser/content/urlbar/UrlbarShared.mjs";
```

Use `UrlbarShared.isInstance(value, iface)` to check DOM interfaces across
browser globals; it calls the interface's chrome-only `isInstance()` method.

## {searchfox}`UrlbarContentUtils.mjs <browser/components/urlbar/content/UrlbarContentUtils.mjs>`

Accessors for browser services used by the input and view, including platform,
containers, private-window state, clipboard reads and URI display formatting.

```JavaScript
import { UrlbarContentUtils } from "chrome://browser/content/urlbar/UrlbarContentUtils.mjs";
```

```{js:autoclass} UrlbarContentUtils
:members:
```
