# How to get a stack trace for a bug report

## Find a crash ID

If the crash reporter opens, review the information it will send before
deciding whether to submit a report.

```{image} img/crashreporter.png
```

Open `about:crashes` and match the time of the crash to an entry in the
submitted reports. Copy the submitted report ID into the bug report.
An unsubmitted report has only a local identifier.

```{image} img/crashlist.jpg
```

## Find reports when Firefox cannot start

Look in `$XDG_DATA_HOME/firefox/Crash Reports`. If `XDG_DATA_HOME` is
unset or relative, use `~/.local/share/firefox/Crash Reports`. For the
`org.mozilla.firefox` Flatpak, look directly under the sandbox's data
directory in `Crash Reports`.

- In `submitted`, the filename without the `.txt` extension gives the
  submitted crash ID. Use the file timestamp to find the right report.
- In `pending`, a `.dmp` file and its matching `.extra` metadata may
  still be available. Successful submission normally removes these files.
  Both may contain sensitive information. Keep them private.

(alternative-ways-to-get-a-stacktrace)=

## Get a stack trace locally

If you have the dump and matching symbols, follow
{doc}`debugging_a_minidump`. If you can reproduce the problem, see
{doc}`capturing_minidump` or {doc}`debugging_firefox_with_gdb`.
Check the stack trace for private data before sharing it.
