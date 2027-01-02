# no-useless-run-test

In xpcshell tests, omit `run_test()` when it only calls `run_next_test()`.
The harness calls `run_next_test()` automatically when there is no `run_test()`
function. A custom `run_test()` that performs additional setup still needs to
start the test queue.
