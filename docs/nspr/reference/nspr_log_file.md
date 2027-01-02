# NSPR_LOG_FILE

This environment variable specifies the file to which log messages are
directed.

## Syntax

```
filespec
```

*filespec* is a filename. The exact syntax is platform specific.

## Description

Use this environment variable to specify a log file other than the
default. If {doc}`nspr_log_file` is not in the environment, then log output
is written to `stdout` or `stderr`, depending on the platform. Set
{doc}`nspr_log_file` to the name of the log file you want to use. NSPR
logging, when enabled, writes to the file named in this environment
variable.
