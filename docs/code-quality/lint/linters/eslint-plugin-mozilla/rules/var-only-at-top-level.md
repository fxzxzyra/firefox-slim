# var-only-at-top-level

Marks all var declarations that are not at the top level invalid.

## Examples of incorrect code for this rule

```js
{ var foo; }
function example() { var bar; }
```

## Examples of correct code for this rule

```js
var foo;
{ let foo; }
function example() { let bar; }
```
