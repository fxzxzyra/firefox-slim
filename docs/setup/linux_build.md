# Building Firefox On Linux

This document will help you get set up to build Firefox on your own
computer. Getting set up can take a while - we need to download a
lot of bytes! Even on a fast connection, this can take ten to fifteen
minutes of work, spread out over an hour or two.

## Requirements

- **Memory:** 4GB RAM minimum, 8GB+ recommended.
- **Disk Space:** At least 30GB of free disk space.
- **Operating System:** A 64-bit installation of Linux. It is strongly advised
  that you use a supported distribution; see {ref}`build-hosts`. We also
  recommend that your system is fully up-to-date.

:::{note}
Some Linux distros are better-supported than others. Mozilla maintains
bootstrapping code for Ubuntu, but others are managed by the
community (thanks!). The more esoteric the distro you're using,
the more likely that you'll need to solve unexpected problems.
:::

(install-python)=

## 1. System preparation

Install Git and Python 3.10 or later. Some Python packages also require your distribution's Python development headers.

Use your system package manager to install the prerequisites.

- For Debian-based Linux (such as Ubuntu): `sudo apt update && sudo apt install curl python3 python3-venv git make`
- For Fedora Linux: `sudo dnf install python3 git`

If you need a version of Python that your package manager doesn't have,
then you can install one with [uv](https://docs.astral.sh/uv/):

```shell
curl -LsSf https://astral.sh/uv/install.sh | sh
uv python install 3.13 --default
```

This installs `python3.13`, `python3` and `python` executables into
`~/.local/bin`. Open a new terminal afterwards so that directory is on your
`PATH`, then run `./mach bootstrap` in the next step. If `python3.13`
is still not found, run `uv python update-shell` and open a new terminal again.

The `--default` flag makes `python3` resolve to the uv managed Python, which
lets `./mach` use it directly. uv marks the flag as experimental. If you would
rather leave `python3` alone, drop `--default`. Only `python3.13` is installed
then, and `./mach` finds it on its own, printing a notice each time it does.

## 2. Set up Firefox Slim

If you already have a Firefox Slim checkout, open a terminal at its root.
Otherwise, clone the repository and enter the new directory.

```shell
git clone https://github.com/fxzxzyra/firefox-slim.git
cd firefox-slim
```

Run the bootstrap command from this checkout.

```shell
./mach bootstrap
```

Select **Firefox for Desktop** to compile the browser from source.
Changes to Rust, C++ or generated bindings require a source build.
[Artifact Mode](/contributing/build/artifact_builds.md) requires compatible prebuilt binaries.

## 3. Build and run

```shell
./mach build
./mach run
```

If your build fails, please reference the steps in the [Troubleshooting section](#troubleshooting).

To customize your build with different options (like optimization levels, debug builds, or project selection), see [Configuring Build Options](configuring_build_options.md).

## Now the fun starts

Time to start hacking! You should join us on [Matrix](https://chat.mozilla.org/),
say hello in the [Introduction channel](https://chat.mozilla.org/#/room/#introduction:mozilla.org), and [find a bug to
start working on](https://codetribute.mozilla.org/).
See the {ref}`firefox-contributors-quick-reference` to learn how to test your changes,
send patches to Mozilla, update your source code locally, and more.

(linux-build-troubleshooting)=
## Troubleshooting

### Build errors

If you encounter a build error when trying to setup your development environment, please follow these steps:
: 1. Copy the entire build error to your clipboard
  2. Paste this error to [gist.github.com](https://gist.github.com/) in the text area
  3. Go to the [introduction channel](https://chat.mozilla.org/#/room/#introduction:mozilla.org) and ask for help with your build error. Make sure to post the link to the gist.github.com snippet you created!

### The CLOBBER file has been updated

This is a normal error to encounter and tends to appear when working on a bug for a long period of time.
If you encounter this error, you need to run `./mach clobber` before running `./mach build`.
Running `./mach clobber` will remove previous build artifacts to restart a build from scratch.
If you are using an artifact build, this will mean that the next build will take slightly longer than usual.
However, if you are using a non-artifact/full build, the next build will take significantly longer to complete.

### Using a non-native file system (NTFS, network drive, etc)

In our experience building Firefox in these hybrid or otherwise complex environments
always ends in unexpected, often silent and always hard-to-diagnose failure.
Building Firefox in that environment is far more likely to reveal the flaws and
shortcomings of those systems than it is to produce a running web browser.
