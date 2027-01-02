# no-browser-refs-in-toolkit

Keeps `toolkit/` independent of the desktop browser by rejecting references
to scripts, resources and localization files provided by `browser/`.

## Examples of incorrect code for this rule

```js
"chrome://browser/content/browser.xhtml"
"moz-src:///browser/components/search/SearchUIUtils.sys.mjs"
"moz-src://foo/browser/components/search/Foo.sys.mjs"
"resource:///modules/BrowserWindowTracker.sys.mjs"
"browser/browser.ftl"
```

## Examples of correct code for this rule

```js
"chrome://global/content/aboutAbout.html"
"moz-src:///toolkit/components/search/SearchService.sys.mjs"
"resource://gre/modules/AppConstants.sys.mjs"
"toolkit/global/aboutFoo.ftl"
```
