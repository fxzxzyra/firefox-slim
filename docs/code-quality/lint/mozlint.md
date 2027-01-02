# MozLint

Linters are used in mozilla-central to help enforce coding style and avoid bad practices.
Due to the wide variety of languages in use, this is not always an easy task.
In addition, linters should be runnable from editors, from the command line, from review tools
and from continuous integration. It's easy to see how the complexity of running all of these
different kinds of linters in all of these different places could quickly balloon out of control.

`Mozlint` is a library that accomplishes several goals:

1. It provides a standard method for adding new linters to the tree, which can be as easy as
   defining a config object in a `.yml` file. This helps keep lint related code localized, and
   prevents different teams from coming up with their own unique lint implementations.
2. It provides a streamlined interface for running all linters at once. Instead of running N
   different lint commands to test your patch, a single `mach lint` command will automatically run
   all applicable linters. This means there is a single API surface that other tools can use to
   invoke linters.
3. It distributes work across processes and combines their results. A
   linter that fails during setup is skipped and reported as a failure.
   Other linters can still run.

In code review (`CODE_REVIEW=1`), Mozlint reports warnings by default.
A linter can opt out of this default with `code_review_warnings: false`
in its YAML configuration. Use `./mach lint --warnings` to see warnings
locally.
