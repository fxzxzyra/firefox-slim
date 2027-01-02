# reject-eager-module-in-lazy-getter

Rejects defining a lazy getter for module that's known to be loaded early in the
startup process and it is not necessary to lazy load it.

## Examples of incorrect code for this rule

```js
ChromeUtils.defineESModuleGetters(lazy, {
  AppConstants: "resource://gre/modules/AppConstants.sys.mjs",
});
```

## Examples of correct code for this rule

In a system module:

```js
import { AppConstants } from "resource://gre/modules/AppConstants.sys.mjs";
```

In a script:

```js
const { AppConstants } = ChromeUtils.importESModule(
  "resource://gre/modules/AppConstants.sys.mjs"
);
```
