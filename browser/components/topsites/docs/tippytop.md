# Top Sites favicons

The bundled `content/tippytop/top_sites.json` maps domains to small favicon files.
`TippyTopProvider` applies these icons to the retained address-bar Top Sites.
Keep each `favicon_url` relative to the manifest and include its file in `jar.mn`.
The removed new-tab tile interface no longer needs large images or tile colors.

The separate `FaviconProvider` reads the `tippytop` Remote Settings collection for
rich favicon URLs and stores fetched icons in Places. Its remote `image_url`
records are independent of the bundled favicon manifest.
