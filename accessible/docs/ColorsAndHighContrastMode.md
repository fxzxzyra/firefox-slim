# Colors and High Contrast Mode

Contrast controls affect the palette available to web pages. The browser
theme and desktop contrast preference also affect the browser window.

## The Contrast Control Settings

The contrast controls in `about:preferences` set
`browser.display.document_color_use`. The default, off (1), lets pages
choose their colors. Automatic mode (0) follows the desktop high-contrast
setting. On (2) forces the user palette. This setting applies to content.
Browser chrome still follows the selected browser theme.

### User-customisable Colors Dialog

With contrast control turned on, the colors dialog lets users choose a
background, foreground and colors for visited and unvisited links.
These choices are stored in the following preferences.

- `browser.display.background_color`
- `browser.display.foreground_color`
- `browser.visited_color`
- `browser.anchor_color`

## Color Usage and System Colors

`PreferenceSheet::Prefs::LoadColors` loads light and dark palettes. For
ordinary page text, backgrounds and links it uses built-in stand-ins when
author colors are enabled or privacy settings require stand-ins. Otherwise
automatic high contrast uses system colors, and explicit high contrast
uses the configured browser colors. The latter uses the light color set
because the dialog edits a single palette.

Chrome uses system colors. GTK resolves these colors in
`widget/gtk/nsLookAndFeel.cpp`. Theme rules can also supply their own
colors. See [HCM settings](HCMSettings.md) for the selection flow.

## High Contrast Mode

### Operating System High Contrast Mode (OS HCM)

Firefox reads the desktop appearance portal's contrast setting and the
GTK theme. A portal contrast value of 1 or a GTK theme name containing
`HighContrast` sets `IntID::UseAccessibilityTheme`. The GTK name check
requires `widget.content.gtk-high-contrast.enabled`, which defaults to true.
See [HCM media queries](HCMMediaQueries.md) for how to style each case.
