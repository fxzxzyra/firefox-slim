# import-content-task-globals

The general test configuration enables this rule for files under `test/`
and `tests/`. It recognizes the globals available to a spawned task based on
the call that creates it. For example, `SpecialPowers.spawn` provides
`content`, while `SpecialPowers.spawnChrome` provides `windowGlobalParent`.
The rule also recognizes existing `ContentTask.spawn` calls.

ESLint adds these names to the scope containing the call. It can therefore
miss an invalid reference outside the task callback.
