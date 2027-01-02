# clang-format

[clang-format](https://clang.llvm.org/docs/ClangFormat.html) is a tool to reformat C/C++ to the right coding style.

## Run Locally

The mozlint integration of clang-format can be run using mach:

```{eval-rst}
.. parsed-literal::

    $ mach lint --linter clang-format <file paths>

```

## Configuration

The linter uses `CLANG_FORMAT` when set. Otherwise it looks for
`clang-tools/clang-tidy/bin/clang-format` in the build tools directory.
The {searchfox}`ignore list <.clang-format-ignore>` excludes files and
directories from formatting.

## Autofix

Mozlint reads the replacements from `clang-format --output-replacements-xml`
and reports the proposed changes. Run `./mach lint -l clang-format --fix`
to apply them.

## Sources

- {searchfox}`Configuration (YAML) <tools/lint/clang-format.yml>`
- {searchfox}`Source <tools/lint/clang-format/__init__.py>`
