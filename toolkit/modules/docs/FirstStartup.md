# FirstStartup

`FirstStartup` runs post-install category tasks when Firefox is launched with
`--first-startup` and a new profile has been created. Existing profiles skip the
tasks and record a `NOT_STARTED` result.

(firststartup-architecture)=

## FirstStartup category tasks

Tasks register in the `first-startup-new-profile` category. When
`first-startup.category-tasks-enabled` is true, `FirstStartup` calls these modules
before opening the first browser window. It spins the event loop until all task
promises settle or `first-startup.timeout` expires. Tasks must tolerate continuing
after the window opens if the timeout is reached.

When category tasks are disabled, no work is scheduled and the result is
`UNSUPPORTED`. `FirstStartup` records its result and timing in the `first-startup`
ping. It does not fetch Normandy recipes or wait for Nimbus initialization.

## List of phases

`FirstStartup.NOT_STARTED`

The `FirstStartup` module has not been initialized (the `init()`
function has not been called). This is the default state.

`FirstStartup.IN_PROGRESS`

`FirstStartup.init()` has been called, and the event loop is
spinning. This state will persist until either all startup tasks
have finished, or time-out has been reached.

The time-out defaults to 30 seconds, but is configurable via the
`first-startup.timeout` pref, which is specified in milliseconds.

`FirstStartup.TIMED_OUT`

The time-out has been reached before startup tasks are complete.

`FirstStartup.SUCCESS`

All registered task promises have settled, and application startup may resume.

`FirstStartup.UNSUPPORTED`

No startup tasks are supported, and `FirstStartup` exited.
