# Partner repacks

(partner-repacks-1)=

We create slightly-modified Firefox releases for some extra audiences

- Funnelcake builds, which are used for Mozilla experiments
- partner builds, which customize Firefox for external partners

We use the phrase "partner repacks" to refer to all these builds because they
use the same process of repacking regular Firefox releases with additional files.
The specific differences depend on the type of build.

We produce partner repacks for some beta builds, and for release builds, as part of the release
automation. We don't produce any files to update these builds as they are handled automatically
(see [updates]).

## Parameters & Scheduling

Partner repacks have a number of parameters which control how they work:

- `release_enable_partner_repack`
- `release_partner_config`
- `release_partner_build_number`
- `release_partners`

`release_enable_partner_repack` controls whether partner repacks are generated.

`release_partner_config` is a dictionary of configuration data which drives the task generation
logic. It's usually looked up during the release promotion action task, using the Github
GraphQL API in the `gecko_taskgraph.util.partners.get_partner_config_by_url()` function, with the
url defined in [taskcluster/config.yml](https://searchfox.org/mozilla-release/search?q=regexp%3A^partner+path%3Aconfig.yml&redirect=true).

That lookup happens only once per release, in the first promotion action that needs it —
normally `promote`. Later phases inherit the resolved config from the most recent previous
graph's `parameters.yml`, so that every phase repacks and publishes the same set of partners.
A partner added to a `default.xml` manifest partway through a release is therefore not picked
up by that release's `push` and `ship` phases; without this, they would create repack tasks
depending on cached tasks whose artifacts predate the new partner (bug 2071912). Use the next
release, or an off-cycle `promote_firefox_partner_repack` run — those flavors deliberately look
the config up again — to build a newly added partner.

`release_partner_build_number` is an integer used to create unique upload paths in the firefox
candidates directory, while `release_partners` is a list of partners that should be
repacked (i.e. a subset of the whole config). Both are intended for use when respinning a few partners after
the regular Firefox has shipped. More information on that can be found in the
[RelEng Docs](https://moz-releng-docs.readthedocs.io/en/latest/procedures/misc-operations/off-cycle-partner-repacks-and-funnelcake.html).

Most of the machine time for generating partner repacks takes place in the `promote` phase of the
automation, or `promote_rc` in the case of X.0 release candidates.

## Configuration

Partner manifests use the [repo](https://gerrit.googlesource.com/git-repo) tool's
`default.xml` format. They identify the repack-scripts and build-tools repositories,
and the partner repositories containing customizations. Some repositories are private.

Each partner configuration is a subdirectory of `desktop`, containing a `repack.cfg`
and a `distribution` directory. Set `linux-x86_64=true` and list the requested
locales in `locales`. A `locale.<name>` override selects the source build for a
custom locale. The task graph passes the selected `partner/subpartner/locale`
combinations to the worker in `REPACK_IDS`. A `distribution.ini` file
provides distribution metadata and preferences; extensions and other customizations
can also be included.

## Repacking process

The Linux partner pipeline produces `target.tar.xz` archives:

- `release-partner-repack` inserts customizations into signed build and locale archives.
- `release-partner-repack-chunking-dummy` creates one task per partner, subpartner and locale.
- `release-partner-repack-repackage-signing` signs each archive with GPG.
- `release-partner-repack-beetmover` publishes the archive and its detached signature.

The repack command is `taskcluster/scripts/release/partner-repack.sh`, which uses
`python/mozrelease/mozrelease/partner_repack.py`. Intermediate artifacts use the
`releng/partner` prefix. Publication paths include the partner, subpartner, partner
build number, platform and locale. No separate installer or archive recompression
stage is needed for this pipeline.

(updates)=

## Updates

It's very rare to need to update a partner repack differently from the original
release build but we retain that capability. A partner build with distribution name `foo`,
based on a release Firefox build, will query for an update on the `release-cck-foo` channel. If
the update server [Balrog](http://mozilla-balrog.readthedocs.io/en/latest/) finds no rule for
that channel it will fallback to the `release` channel. The update files for the regular releases do not
modify the `distribution/` directory, so the customizations are not modified.

[Bug 1430254](https://bugzilla.mozilla.org/show_bug.cgi?id=1430254) is an example of an exception to this
logic.
