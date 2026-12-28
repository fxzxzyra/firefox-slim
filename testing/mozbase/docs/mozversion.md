# {mod}`mozversion` --- Get application information

[mozversion](https://hg.mozilla.org/mozilla-central/file/tip/testing/mozbase/mozversion)
provides version information such as the application name and the changesets
that it has been built from. This is commonly used in reporting or for
conditional logic based on the application under test.

## API Usage

```{eval-rst}
.. automodule:: mozversion
    :members: get_version
```

### Example

```python
import mozversion

version = mozversion.get_version(binary="/path/to/firefox")
for key, value in sorted(version.items()):
    if value:
        print(f"{key}: {value}")
```

## Command Line Usage

Run `mozversion --binary=/path/to/firefox` to read `application.ini` and
`platform.ini` next to the executable. Symbolic links are resolved first.
Run `mozversion` without arguments to read both files from the current directory.

```
$ mozversion --binary=/path/to/firefox-bin
application_buildid: 20131205075310
application_changeset: 39faf812aaec
application_name: Firefox
application_repository: http://hg.mozilla.org/releases/mozilla-release
application_version: 26.0
platform_buildid: 20131205075310
platform_changeset: 39faf812aaec
platform_repository: http://hg.mozilla.org/releases/mozilla-release
```
