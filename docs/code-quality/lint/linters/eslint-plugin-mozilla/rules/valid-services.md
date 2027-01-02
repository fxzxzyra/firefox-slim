# valid-services

Checks service names in expressions such as `Services.io` and `lazy.Services.io`.
To refresh the interface mapping after a build, copy
`<objdir>/xpcom/components/services.json` to
`tools/lint/eslint/eslint-plugin-mozilla/lib/services.json`.
The rule also recognizes services registered without an interface.

Use [valid-services-property](valid-services-property.md) to check members of
the service itself.

## Examples of incorrect code for this rule

```js
Services.foo.fn();
```

## Examples of correct code for this rule

```js
Services.io.newURI("https://example.org/");
```
