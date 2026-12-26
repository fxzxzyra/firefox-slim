# Debugging & Logging

The address bar and the search bars log through `UrlbarShared.getLogger()`.
Its `loglevel` pref sets the level for every logger. Use the Browser Toolbox or
Browser Console to inspect the browser-window inputs and their providers.

## Logging from code

`UrlbarShared.getLogger({ prefix })` returns a console-like logger. The prefix
helps identify the source module of a message, and the logger for a given
prefix is created once.

```JavaScript
const logger = UrlbarShared.getLogger({ prefix: "MyModule" });
logger.debug("Starting a query", { queryContext });
```

Providers don't call it directly. `UrlbarProvider` has a
`logger` getter that prefixes its messages with `Provider.<name>`, and a
provider's `this.logger` messages therefore read `URLBar - Provider.<name>`.

`browser.urlbar.loglevel` sets the maximum level to log, and defaults to
`Error`. Set it to `Debug` or `All` to see more. Each logger reads the pref when
it logs, so a change takes effect without a restart.

## Where the output appears

A logger created in a chrome realm uses `console.createInstance`. Its output
goes to the Browser Console, and also to the terminal on a local build, where
`devtools.console.stdout.chrome` defaults to true. Mochitests set the pref, so
this output reaches the test log.

## Which toolbox to open

Open the toolbox of the process that runs the code you are looking at.

| Code | Where it runs | Open |
| --- | --- | --- |
| `UrlbarParentController`, providers, the muxer, `ProvidersManager` | Parent process | Browser Toolbox (Ctrl+Alt+Shift+I) or the Browser Console (Ctrl+Shift+J) |
| The address bar's input and view | Browser window | Browser Toolbox |
| `UrlbarChildController` | With its input, so the same as the input | The toolbox of that input |

The two controllers log under different prefixes, `Controller` and
`ChildController`, so one `loglevel` setting shows query orchestration and UI
notification dispatch together in the Browser Console.
