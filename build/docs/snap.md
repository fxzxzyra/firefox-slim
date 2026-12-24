(snap)=

# Firefox Snap Packaging

This page explains interactions between Firefox and Snap packaging format.

## Where is the upstream

The code reference itself is mozilla-central, but the packaging is being worked
within the [Canonical's firefox-snap repository](https://github.com/canonical/firefox-snap/).

This packaging includes a few more bits and dependencies, including compiler.
It will also re-download the mercurial repository: this is on purpose.

## Where to report bugs

All bugs should be reported to Bugzilla's `Third Party Packaging` component,
and marked as blocking `snap` meta-bug.

## Full build process

There may be a few differences between a simple repack and a real full build of
the Snap, you can find mention of the repackage usage below.

The following steps should be enough, assuming you have properly setup:

- `snapcraft` (see [quickstart doc](https://snapcraft.io/docs/snapcraft-quickstart))
- `LXD` (see [providers doc](https://snapcraft.io/docs/build-providers))

While the documentation still refers to `Multipass`, the Firefox Snap and its
dependency had some requirements that made it better suited to use `LXD`.

When performing the checkout, please keep in mind the branch mapping:

- `edge` is our `nightly`
- `beta` is our `beta`
- `stable` is our `release`
- `esr` is our `esr`

```shell
git clone https://github.com/canonical/firefox-snap --branch BRANCH
snap run snapcraft
```

You should end up after some time with two files: `firefox-XXX.snap` and
`firefox-XXX.debug`. The first one is the package you will want to `snap
install` while the second one holds your debugging symbols.

You can then install the package:

```shell
sudo snap install --name firefox --dangerous ./path/to/firefox-XXX.snap
```

If you want to have parallel installs, then you can change the `--name firefox`
to something else. This will be the name you use for `snap run
installed-name`, e.g., `--name firefox_nightly` will require you to run
`snap run firefox_nightly`.

`Snap` has a notion of plugs and slots, and some gets automatically connected
in various ways, including depending on the `Snap Sore` itself, and if you
manually install as `firefox` it should reuse them (but you might do bad
things with your profile). If you install using another name, then the `Snap
Store` automatic connection will not happen and this can result in a broken
state. Inspecting `snap connections firefox` using a store-installed snap
should get your an accurate list that you can replicate.

## Cross-compilation

There is now support for cross-compilation for `arm64`.
To produce cross-compiled version locally:

- follow the steps above for building, except you need to pass
  `--build-for=ARCH` to `snapcraft`
- this needs `snapcraft` of at least v8.x
- make sure you uncomment the `##CROSS-COMPILATION##` lines due to Launchpad
  limitations

## How to hack locally

After a successful build, you can also build a Snap by performing a repackaging
using the `mach repackage snap` tool. This requires a `snapcraft` working
installation relying on `LXD`, which installation steps are
[documented upstream](https://snapcraft.io/docs/build-providers).
