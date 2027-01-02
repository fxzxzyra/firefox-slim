# import-browser-window-globals

Makes globals shared by the browser window available to ESLint when checking
scripts loaded into that window. The rule matches each file by its path relative
to the source root.

The browser window environment discovers scripts loaded by `browser-main.js`
and `global-scripts.js`. Scripts loaded through other includes are listed in
`EXTRA_SCRIPTS` in `lib/environments/browser-window.mjs`.
