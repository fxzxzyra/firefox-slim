# no-arbitrary-setTimeout

In browser and xpcshell tests, wait for the event that signals completion.
An arbitrary delay can make the test intermittent. A zero delay is allowed
when the test only needs to yield to the event loop. For that case, consider
`TestUtils.waitForTick()`.

## Examples of incorrect code for this rule

```js
setTimeout(checkResult, 500);
```

## Examples of correct code for this rule

```js
setTimeout(checkResult, 0);
```
