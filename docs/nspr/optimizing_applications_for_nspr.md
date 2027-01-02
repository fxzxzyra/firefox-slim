# Optimizing applications for NSPR

## Waiting for I/O on Linux

NSPR uses POSIX threads on Linux. A blocking call stops the calling
thread from servicing other requests. When a thread handles multiple
sockets, use {doc}`nonblocking_io_in_nspr` and {doc}`reference/pr_poll`
to wait for readiness across the set.

To wake a poll loop for shutdown, add the descriptor returned by
`PR_NewPollableEvent` to the set with `PR_POLL_READ`. Signal it with
`PR_SetPollableEvent` from another thread. When the descriptor becomes
readable, call `PR_WaitForPollableEvent` to clear the event before
polling again. Destroy it with `PR_DestroyPollableEvent` once no
thread can access it.

Check the limits of {doc}`reference/pr_interrupt` before relying on it
to stop a worker. In particular, it cannot interrupt a blocking read
from standard input.
