# Creating a cookie log

(enabling-cookie-logging)=

## Enabling Cookie Logging

From the Firefox source root on Linux, start a development build with
debug logging enabled for the `cookie` module:

```sh
MOZ_LOG=cookie:4 MOZ_LOG_FILE="$HOME/cookie-%PID.log" ./mach run
```

## Creating the Log

Reproduce the problem and exit Firefox. Look in your home directory for
the log files. Firefox replaces `%PID` with the process ID, so a single
run can produce several files.

Cookie logs can contain request URLs and session cookies. Use a test
profile and remove sensitive data before sharing any excerpts.
