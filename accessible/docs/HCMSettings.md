# HCM Settings

Several Firefox settings work together to determine how web content and browser chrome are rendered. They can be hard to keep track of! Use the flowcharts below for quick reference.

## Settings that control color usage in browser chrome

A desktop high-contrast preference can change the styles selected by
`prefers-contrast` while leaving the browser theme active. An explicit
forced-colors override on a browser window can also affect theme selection.

```{mermaid}
flowchart TD
A[Are forced colors active in this window?]
A -->|Yes| B[Is the forced colors theme override enabled?]
B -->|Yes| C[Use the default browser theme]
B -->|No| D[Keep the selected theme]
A -->|No| D
```

## Settings that control color usage in content

- Colors Dialog (about:preferences > Contrast Control)
- Extensions like Dark Reader, or changes to user.css, may override author specified colors independent of HCM.

```{mermaid}
flowchart TD
A[Which option is selected in 'Contrast Control'?]

A -->|Use platform's contrast settings| B[Does the desktop request high contrast?]
A -->|Off| H
A -->|On| I[Force the user palette]

B -->|Yes| C[Force the system palette]
B -->|No| H[Allow page colors]
```

Privacy settings can substitute stand-in colors. See [color selection](ColorsAndHighContrastMode.md#color-usage-and-system-colors).
