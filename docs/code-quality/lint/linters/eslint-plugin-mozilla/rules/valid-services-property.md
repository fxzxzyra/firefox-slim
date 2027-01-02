# valid-services-property

Checks methods and constants against the service's XPIDL interfaces and their
parents. Services without an interface are skipped. The
[valid-services](valid-services.md) rule checks the service name.

This rule requires a full build to run, and is not turned on by default. To run
this rule manually, use:

```console
MOZ_OBJDIR=objdir-ff-opt ./mach eslint --rule="mozilla/valid-services-property: error" *
```

## Examples of incorrect code for this rule

Assuming `foo` is not defined within `Ci.nsIIOService`.

```js
Services.io.foo();
```

## Examples of correct code for this rule

```js
Services.io.newURI("https://example.org/");
```
