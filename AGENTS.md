# Firefox Slim dependency ownership

- Trace all retained consumers before deciding whether to keep or remove a foundational library as a whole. Keep the imported source and Mozilla's patches identical to the Firefox upstream version. Never directly edit or partially prune a retained library.
- Apply dependency ownership rules by provenance throughout the tree, including dependencies outside `third_party`. Distinguish library source from Firefox-owned build integration; platform cleanup must not delete retained library source.
- Discuss libraries whose scope no longer fits a foundational dependency with the user. Do not reclassify or relocate a library to justify internal changes.
- Prioritize confirmed browser-feature removals and their dependency closures, including inspection of `third_party`; remove complete unused libraries without a separate feature decision. Continue Firefox-owned non-Linux platform cleanup after the functional removals are complete.
- Audit retained libraries when removing a feature. First look for a clean solution in Firefox-owned code. A downstream patch is a last resort only when strictly necessary, including when a clean feature removal would otherwise require stubs or leave unwanted functionality in place.
- Before preparing or changing a downstream library patch, explain the dependency chain, why first-party changes are insufficient, the proposed scope and the upstream maintenance cost. Discuss it with the user and obtain explicit approval for that patch.
- After approval, follow Firefox's patch layout and application process for the library. Make the changes in a separate Git checkout of the corresponding source and export the patch with Git. Never hand-edit patch contents. Approval covers only the agreed patch and never permits direct changes to the imported baseline.
- Remove browser features and their consumers in first-party code. Remove a complete dependency only after it has no retained consumers, and update dependency, build and packaging declarations together.
- Directly maintained browser product implementations belong with their first-party owners, not under `third_party`. Mozilla authorship alone does not determine ownership: independently maintained foundational libraries remain dependencies.
- Preserve upstream revision and license information when adopting product code into the first-party tree. Integrate reviewed upstream commits rather than replacing that code through bulk vendoring.

# Unified browser management

- Firefox View is the single full management surface for bookmarks, browsing history, open/recently closed tabs and downloads. Move existing capabilities and route their entry points there; remove superseded built-in sidebar pages and consumers once their replacements are covered.
- Keep the sidebar for extension pages. Preserve vertical tabs as a separate browser layout capability. Lightweight bookmark menus and download progress remain quick access, rather than competing full management pages.
- Reuse retained implementations and adapt meaningful existing tests. Do not publish a partially migrated interface as a completed consolidation.
- Host extension action popups in the sidebar while preserving popup API identity, permission checks and create-on-open/destroy-on-close lifecycle. Moving focus to the webpage must not close the popup. Keep native sidebarAction pages distinct.

# Refactoring feature boundaries

- Treat examples as clues to a category-wide review, including earlier downstream changes. Audit declarations, implementations, callers, generated inputs, tests and installation together; a local fix is not a completed overall review.
- Reconnect feature boundaries to retained features or foundational libraries when the maintenance benefit justifies the effort. Review broad rewrites for duplication of existing mechanisms; do not retain obsolete adapters, stubs or unreachable fallback paths.
- Judge patch size by maintenance cost rather than line count. Remove superseded UI containers while preserving extension capabilities, permission enforcement and the API identity of retained extension views.
- The relaxed profile-compatibility policy applies during rapid iteration. Stable downstream updates must preserve valuable user data through migrations; cheaply regenerated caches are a separate case.

# Extension compatibility

- Preserve extension API contracts, permission checks, settings precedence and ordinary extension capabilities when removing built-in browser features. Audit schemas, implementation, events and consumers together; do not remove an interface merely because its original backend was removed.
- Reuse retained implementations at feature boundaries. Show the extension controlling password settings only while a controller exists; keep built-in password storage removed.
- Keep browsingData.removePasswords() callable when no passwords are stored. A mixed removal request must still clear the other selected data.
- Local AI and the experimental `trial.ml` extension API remain explicitly excluded by user decision.

# Warnings

- Follow upstream warning practices: leave warning types already present in upstream code unchanged, including the same patterns in downstream-modified code. Fix warnings specific to downstream changes; follow upstream when it fixes shared warning patterns. Do not perform unrelated upstream warning cleanup.

# Tests

- Test functional behavior, lifecycle, permissions and failure boundaries affected by changes. Adapt existing coverage where possible. Do not assert incidental UI wording, formatting or private implementation details merely to mirror the implementation. These requirements apply throughout the project.

# Replacement of legacy implementations

- When old and new implementations coexist, audit whether the retained new implementation covers the old implementation's required behavior, including extensions, keyboard access and accessibility. Do not preserve an obsolete implementation or its toggle merely because upstream still carries it or because tests exercise it. Once replacement is established, remove the legacy implementation, exclusive configuration, resources and tests together; adapt generic tests to retained functionality.

# Linux platform removals

- When removing a first-party capability because upstream does not support Linux, record the unsupported mechanism and its upstream source evidence. Reassess such removals during upstream integration; restore the capability when upstream adds a usable Linux implementation. Do not treat temporary platform absence as a permanent product rejection.
- The approved VR cleanup covers the independent VR process and its unsupported system shared-memory transport. Preserve the Linux in-process service, OpenVR/OSVR, WebVR/WebXR interfaces, controllers, haptics and puppet testing.
- Removing the built-in password manager must preserve user-installed password manager extensions, including content-script injection, standard form DOM access, field filling and normal form events. Internal privileged submission-inference hooks are not extension APIs.

# System integration

- Prefer Linux system integration and remove built-in controls that bypass system management. Review the actual configuration sources and consumers when applying this principle.

- Honor both standard proxy environment variables and system proxy settings, including GNOME and other supported desktop providers. Keep browser-owned global proxy configuration removed. Do not expose them through extension settings or persist proxy credentials.
- Preserve per-request extension proxy selection, HTTP proxy authentication and proxy-side DNS for SOCKS4a and SOCKS5.

# Linux installation boundaries

- Use configured FHS library, helper and data directories directly. Do not reintroduce adjacent-library layout probing, resource aliases in the private library directory or fallbacks to abandoned installed layouts.
- Select build-tree execution explicitly with the existing `MOZ_DEVELOPER_OBJ_DIR` environment through mach and test launchers. Keep this development boundary separate from installed paths and from migrations of valuable profile data.

# Linux runtime libraries

- During each dependency review, implement compatible runtime-library reuse with a reversible build selection, rather than only listing candidates.

- Prefer compatible libraries already provided by the target GNOME/freedesktop runtime to reduce bundled code and compilation. Audit both existing system-library options and first-party integrations that could be adapted to public system APIs; absence of a configure switch is not proof that a system library cannot be used. Verify runtime/SDK availability, required APIs and build features, and retained isolation before replacing a backend.

# Global instructions
Limit the amount of comments you put in the code to a strict minimum. You should almost never add comments, except sometimes on non-trivial code, function definitions if the arguments aren't self-explanatory, and class definitions and their members.

Do not remove existing comments unless they are directly related to what you are changing.

If you see a good first bug that isn't directly related to your work, don't hesitate to propose it as a good first bug (see the `file-good-first-bug` skill).

The Firefox repository is very big and so it isn't advised to blindly run rg or grep commands without specifying a narrow set of directories to search. When local text search via shell is necessary, prefer `rg` over `grep` as it is faster. There are tools available to help, see next section.

When working on anything under any of the following directories:
 - `js/`
 - `gfx/wr/`
 - `layout/`
 - `third_party/nss/`
 - `browser/extensions/newtab/`
 - `dom/media/`
Open `AGENTS.md` contained directly in the directory, using the `Read` tool instead of `cat` or `sed`, this overrides the default harness instruction to use bash commands instead of `Read`. `third_party/nss/` is imported from upstream and has a `CLAUDE.md` instead; read that one.

## Tooling for Firefox work
- Some tools useful for Firefox work are available in the `moz` MCP server
- Firefox is a very large repository, and it isn't efficient to search with usual tooling. When working on Firefox, you MUST use the `searchfox-cli` tool if you want to know about something. Its `--help` flag will show the options, but you probably want:
```
searchfox-cli --define 'AudioContext::AudioContext' # get function impl
searchfox-cli --define 'AudioSink' # get class definition
searchfox-cli --path ipdl -q 'MySearchTerm' # search for a text string, restrict on path
searchfox-cli --id AudioSink -l 150 --cpp # search for identifier audio sink in C++ code, 150 results max
```
- For C++, Rust and Java code, prefer searching for identifiers with `searchfox-cli`. Use text search restricted by path otherwise.
- Do not try to use identifier search for front-end identifiers like JS object or function names, CSS classes or HTML custom element names.
- `searchfox-cli`'s `--path` can only be provided once, but supports globs so you can combine a path with a file extension restriction.
- If you must use regular expressions with `searchfox-cli`, don't forget the `--regexp` flag.
- Use the `searchfox-cli` tool, only using `rg` or usual local tools if you need to find information about something
that has definitely changed locally. If you're unsure, ask.
- If recommended tooling (e.g. `searchfox-cli`, `treeherder-cli`) is missing, run `./mach bootstrap` to install it; if it reports it needs updating, let the user know.
- If you can't find something quickly, it is better to ask than run local searches.
- `./mach` is the main interface to the Mozilla build system and common developer tasks. Important commands are listed here, and you can run `./mach help` for a full list of commands. If you want additional details for a given command, you can run `./mach COMMAND --help`
- `./mach format`: Format code. Run it without additional parameters to format all the files you have modified
- `./mach build`: Build the project. Full builds can take a long time, up to tens of minutes.
- `./mach test --auto`: Run tests
- `./mach run`: Run the project
- `./mach doc --no-serve --no-open`: Build the documentation
- `./mach python --virtualenv <virtualenv_name>`: Execute Python of a Mach command's virtualenv. Value of `virtualenv_name` is in relevant `@Command` decorator. This avoids `ImportError`s.
- `treeherder-cli`: Pull CI results for a try push.
- Use the MCP resource `@moz:bugzilla://bug/{bug_id}` to retrieve a bug
- Use the MCP resource `@moz:phabricator://revision/D{revision_id}` to retrieve a Phabricator revision

## Fixing review comments
Use `@moz:phabricator://revision/D{revision_id}` to retrieve the revision and its comments.

You can find the review identifier by inspecting the commit log with:

- `jj log -T builtin_log_detailed` if using `jj`
- `git log -v -l 10` if using git

## Referring to code in bugs, reviews and commit messages

- **Reference a name, not a position.** This text outlives the code it describes, so cite a selector, function, class, pref or flag name; name a file without a line, and avoid positional phrasing ("the rule above X").
- **Where a location genuinely helps, use a Searchfox permalink.** Get it from `searchfox-cli -q <term> -p <path> --permalink`, which pins the revision Searchfox has indexed. Indexing lags landing by up to a day and an unindexed revision still answers HTTP 200, so a URL built by hand from `git log` has to be verified by grepping the page for content you expect. The form is `https://searchfox.org/firefox-main/rev/<sha>/<path>#<line>`, and the anchor also takes `#169-176` or `#9,12`. The `/source/<path>` form follows tip and rots like a bare line number, so where Searchfox cannot cite the code yet, name the file and quote the lines instead.

## Workflow
- This repository moves fast. If the local checkout looks old compared to `origin/main`, suggest pulling the latest changes before going further.
- You can run tests by using `./mach test --auto`. Once you are satisfied with the tests you run locally, ask the user if they would like you to use `mach try auto` to run tests in CI
- When running slow commands like `./mach test`, `./mach mochitest`, etc., NEVER pipe their output through `tail`, `grep`, `head`, or other filters. Instead redirect output to a temporary file in `artifacts/` (create if necessary) and selectively read this file. This avoids having to re-run slow commands multiple times to extract different pieces of information.
- Do not run `./mach build faster` when only front-end test files (JS, HTML, etc.) were modified — they don't need compilation.
- Running tests with `--headless` is preferred if possible for the patch.
- Never submit patches to Phabricator without explicit user approval.
- In commit messages, group reviewers use a `#` prefix: `r?#group-name` (e.g. `r?#linter-reviewers`), while individual reviewers do not: `r?username`
- Refer to a bug by number as `bug NNNNNN`, and to one of its comments as `bug NNNNNN comment N`; Bugzilla and Phabricator auto-link that form case-insensitively, so capitalize where a sentence or commit subject starts. A bare `comment N` only resolves within the bug it belongs to, so spell the bug number out in commit messages, review comments and other bugs. Comment numbering is 0-based with the description as comment 0: take the number from a comment's `count` field rather than counting the comments you fetched.
- Never put `DONTBUILD` (or `CLOSED TREE`) in the `-m` message of `mach try fuzzy` / `mach try compare` when you want builds to actually run. The Gecko decision task scans the message and on `DONTBUILD` strips every task from the graph: the decision task itself succeeds (Treeherder shows green) but no builds are scheduled.
- When doing Android and Desktop front-end-only changes, use the special `./mach build faster` to skip all C++/Rust compilation.
- Conversely, for C/C++/Obj-C/Rust only changes you can use the special `./mach build binaries` to skip all front-end-related tasks.

## Downstream data compatibility

During rapid development, compatibility with upstream Firefox profiles and
previous downstream revisions is not required. This is a temporary development
policy, not a permanent permission to lose data on updates. Do not retain removed
implementations or aliases solely for upstream compatibility.

Once the downstream stabilizes, updates between downstream versions must preserve
valuable user data and include the required schema/data migrations. Bookmarks,
browsing history and user configuration must not be discarded merely because a
version differs. Design current cleanup boundaries so a missing migration path
cannot silently become destructive recovery. Current-version persistence and
runtime lifecycle behavior must remain correct throughout development.

Only unimportant generated data that is inexpensive to recreate, such as
rebuildable caches, may be invalidated and regenerated. Judge this by user value
and regeneration cost; program-written data is not automatically expendable.
Consider import/export interoperability separately when useful.

# Downstream CI scope

- The restriction on CI edits applies only to GitHub workflows. Taskcluster and project build/test configuration may be updated within the authorized source-cleanup scope.

# Names after downstream refactoring

- Review names against the actual responsibilities retained downstream. When a feature has changed substantially, choose accurate names for its modules, classes, functions and preferences rather than preserving upstream terminology by inertia.
- This applies to all names, not only preferences. Keep Firefox upstream names when responsibilities have not materially changed; do not rename unchanged behavior merely for style.
- Rename declarations, consumers, defaults, experiment configuration, generated inputs and meaningful tests together. Preserve established external contracts, including WebExtension API identities and settings precedence, as required by the extension compatibility policy.
- Apply the current rapid-development data policy to internal preference renames; do not add unreachable old-name fallback paths. Once downstream stabilizes, preserve valuable user configuration through explicit migrations when names or schemas change.
