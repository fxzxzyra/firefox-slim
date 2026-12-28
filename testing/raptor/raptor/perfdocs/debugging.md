# Debugging

```{contents}
:depth: 2
:local: true
```

## Debugging Desktop Product Failures

As of now, there is no easy way to do this. Raptor was not built for debugging functional failures. Hitting these in Raptor indicates that we lack functional test coverage so regression tests should be added for those failures after they are fixed.

To debug a functional failure in Raptor you can follow these steps:

1. Add `--verbose` to the task's `mozharness.extra-options`.
2. Use `--setenv MOZ_LOG=...` to enable browser logging.
3. Push to try if you cannot reproduce the failure locally.

You can follow [bug 1655554](https://bugzilla.mozilla.org/show_bug.cgi?id=1655554) as we work on improving this workflow.

In some cases, you might not be able to get logging for what you are debugging (browser console logging for instance). In this case, you should make your own debug prints with printf or something along those lines ([see :agi's debugging work for an example](https://matrix.to/#/!LfXZSWEroPFPMQcYmw:mozilla.org/$r_azj7OipkgDzQ75SCns2QIayp4260PIMHLWLApJJNg?via=mozilla.org&via=matrix.org&via=rduce.org)).

### Debugging TP6 and Killing the mitmproxy Server

Regarding debugging Raptor pageload tests that use mitmproxy (i.e. tp6, gdocs). If Raptor doesn't finish naturally and doesn't stop the mitmproxy tool, the next time you attempt to run Raptor it might fail out with this error:

```
INFO -  Error starting proxy server: OSError(48, 'Address already in use')
NFO -  raptor-mitmproxy Aborting: mitmproxy playback process failed to start, poll returned: 1
```

This means the mitmproxy server was already running before, so it could not start up. In this case, you need to kill the mitmproxy server processes, i.e:

```
mozilla-unified rwood$ ps -ax | grep mitm
5439 ttys000    0:00.09 /Users/rwood/mozilla-unified/obj-x86_64-apple-darwin17.7.0/testing/raptor/mitmdump -k -q -s /Users/rwood/mozilla-unified/testing/raptor/raptor/playback/alternate-server-replay.py /Users/rwood/mozilla-unified/obj-x86_64-apple-darwin17.7.0/testing/raptor/amazon.mp
440 ttys000    0:01.64 /Users/rwood/mozilla-unified/obj-x86_64-apple-darwin17.7.0/testing/raptor/mitmdump -k -q -s /Users/rwood/mozilla-unified/testing/raptor/raptor/playback/alternate-server-replay.py /Users/rwood/mozilla-unified/obj-x86_64-apple-darwin17.7.0/testing/raptor/amazon.mp
5509 ttys000    0:00.01 grep mitm
```

Then just kill the first mitm process in the list and that's sufficient:

```
mozilla-unified rwood$ kill 5439
```

Now when you run Raptor again, the mitmproxy server will be able to start.

## Debugging local Python environment

Sometimes your local system python will not behave as expected with some of the performance test suites (like Raptor) due to how the virtual environment gets set up. It is presently unclear what the underlying reason is for this, and this issue seems to pop up most frequently on macOS and sometimes Linux.

To determine if this may be the issue, the failure log will likely have something like `'/usr/local/lib/Python3' (no such file), '/usr/lib/Python3' (no such file)` within it.

If clobbering your environment and/or removing your `obj-*` directory does not work, it is recommended that you consider trying an alternative method to managing your local python environment like e.g. [pyenv](https://github.com/pyenv/pyenv). There are some other alternatives [listed here](/build/buildsystem/python.md#installing-python-manually) as well.

For example if you choose to use pyenv, after following the [installation instructions](https://github.com/pyenv/pyenv#installation) you can use pyenv to install and manage multiple Python versions, and easily switch back and forth between them. Pyenv uses shim executables to intercept your Python commands, and as a result, provide a way to supersede the system python/mozilla-central virtual env issues mentioned above. Further information on how it works can be [found here](https://github.com/pyenv/pyenv#how-it-works). **Note** you `may` have to reinstall moz-phab upon installing and using a new Python version through pyenv, but this is fairly simple to do so.

If these suggestions do not work, reach out to #perftest on Element!
