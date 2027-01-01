# SmartBlock Embeds

SmartBlock Embeds lets users load a blocked embed without turning off
Enhanced Tracking Protection for the whole site. Allowing an embed lets
its provider load scripts that can track the user.

## How an embed loads

1. When tracking protection blocks a supported script, the WebCompat
   extension substitutes a SmartBlock shim. The shim replaces the affected
   embeds with placeholders.
2. Clicking a placeholder calls `trackingProtection.openProtectionsPanel()`.
   For the active tab, this opens the blocker view of the Trust Panel.
   The controls are briefly disabled to prevent accidental activation.
3. The panel uses `SmartBlockEmbeds.getToggles()` to match the current
   document's content blocking log to supported providers. Multiple origins
   for the same shim share one toggle.
4. Turning on a toggle sends `smartblock:unblock-embed` to WebCompat. The
   extension records the choice for the host and asks the shim to restore
   the embeds and load the original script. Private and regular windows
   keep separate choices.
5. Turning the toggle off sends `smartblock:reblock-embed`. WebCompat
   removes the exception and reloads the tab so the shim can run again.

![SmartBlock placeholder with a button to allow an embed](media/placeholder.png)

## Preferences

`extensions.webcompat.smartblockEmbeds.enabled` controls SmartBlock Embeds.
Disabling all WebCompat shims with `extensions.webcompat.enable_shims` also
disables embed replacements.

For troubleshooting, use `about:compat` to enable or disable an individual
shim for the current session. This changes the shim itself. The Trust Panel
toggle controls whether to allow the original embed on the current host.
