# Enterprise Policies

## Introduction

Enterprise policies control Firefox behavior and let you centrally manage various aspects of Firefox across devices.
Policies are loaded from `SysConfD/policies/policies.json`: normally `/etc/firefox/policies/policies.json`, or `/app/etc/firefox/policies/policies.json` inside Flatpak. Define the desired behavior in that JSON file.

The supported policies are listed in `about:policies` and the shipped `policies-schema.json`. The [Firefox Admin Documentation](https://firefox-admin-docs.mozilla.org/) describes upstream policies; policies for features removed downstream are not available.
For other resources for deploying Firefox in an organization, see the [Firefox Enterprise](https://www.firefox.com/en-US/browsers/enterprise/) page.

## Kiosk Mode

Firefox Kiosk Mode is a basic full-screen mode intended for environments where the content displayed in the browser is controlled by a kiosk owner.
It's designed for cases where users have no keyboard access or where keyboard access is restricted (particularly <kbd>Ctrl</kbd> and <kbd>Alt</kbd>).
Kiosk administrators are responsible for ensuring that content displayed on the device cannot unexpectedly navigate users away.

To run Kiosk Mode, start Firefox from the command line with the `--kiosk` option:

```bash
firefox --kiosk
# Or provide a URL
firefox --kiosk 'https://example.com/my-dashboard'
```

To put the kiosk window on a particular monitor, use `--kiosk-monitor` with the monitor number, instead:

```bash
# --kiosk-monitor implies --kiosk
firefox --kiosk-monitor 1 'https://example.com/my-dashboard'
```

Kiosk Mode does three main things:

1. Main browser windows (not popup windows) switch to full-screen mode that can't be exited within Firefox.
2. The context menu isn't shown.
3. Status for URLs and page loading isn't shown.

Two policies that are important for for a kiosk are
[UserMessaging](https://firefox-admin-docs.mozilla.org/reference/policies/usermessaging/) and
[DisableFirefoxStudies](https://firefox-admin-docs.mozilla.org/reference/policies/disablefirefoxstudies/).
`UserMessaging` controls address-bar interventions and Firefox Labs access. `DisableFirefoxStudies` controls participation in studies.

Kiosk mode does not block `about:` pages or developer tools. Use the corresponding policies when these restrictions are needed.

## Configuration examples

The `helpers/sample*.json` files demonstrate local policies for add-on installation,
bookmarks, proxies and website filtering. They are configuration examples, not
files loaded automatically at startup. `schemas/configuration.json` describes the
complete configuration file and references the adjacent `policies-schema.json`.

## Certificate installation

`Certificates.Install` accepts absolute certificate file paths and file names.
Relative names are looked up in the `certificates` subdirectory of these roots,
in order:

1. The packaged distribution directory, `XREAppDist`.
2. The user configuration directory, `UAppCfg`.
3. The system configuration directory, `SysConfD`.

The latter two are normally `$XDG_CONFIG_HOME/firefox` and `/etc/firefox`;
Flatpak uses its application-scoped user configuration directory and
`/app/etc/firefox`. Use an absolute path to install a certificate from a
different directory.

## Policy schema and metadata

For policies, there is a schema file located at {searchfox}`policies-schema.json <browser/components/enterprisepolicies/schemas/policies-schema.json>`.
Documentation and admin tools read this schema and can describe a policy without having to hardcode details about it beforehand.
The following `policies-schema.json` members are **required** for each policy:

`description`
: The description is written for the admins setting it and covers what the policy does.

`x-category`
: The category the policy is listed under, such as `Security` or `Bookmarks`.

`x-compatibility`
: Which release channels the policy is available, described below.

`x-restart-required`
: Whether the policy needs a restart before it's applied. Firefox ignores this since it applies all policies at startup, so set it to `true` for a new policy. Firefox Enterprise is the only consumer.

`examples`
: At least one value an admin could set, in the shape the policy accepts.

For each policy, the required members are enforced by a meta file
{searchfox}`policies-schema.meta.json <browser/components/enterprisepolicies/schemas/policies-schema.meta.json>`,
which is checked by
{searchfox}`test_policies_schema.js <browser/components/enterprisepolicies/tests/xpcshell/test_policies_schema.js>` xpcshell tests.

### Compatibility data

An `x-compatibility` block states the first version that supports a policy:

```json
"x-compatibility": {
  "firefox": { "version_added": "141" },
  "firefox_esr": { "version_added": "140.1.0" },
  "firefox_enterprise": { "version_added": "149" }
}
```

In an `x-compatibility` block, all three release channels are required.
A version for each channel is a string of up to three numbers, or `false` if the channel doesn't support the policy.

An optional `notes` member can accompany compat information.
Notes as a sibling of all channels apply to every channel:

```json
"x-compatibility": {
  "firefox": { "version_added": "155" },
  "firefox_esr": { "version_added": false },
  "firefox_enterprise": { "version_added": "155" },
  "notes": [
    "This note applies to all release channels."
  ]
}
```

Notes inside a release channel apply only to that channel:

```json
"x-compatibility": {
  "firefox": {
    "version_added": "60",
    "notes": "The policy accepted an object form in 123, and accepts a boolean form since 134."
  },
  "firefox_esr": { "version_added": "60" },
  "firefox_enterprise": { "version_added": "149" }
}
```
