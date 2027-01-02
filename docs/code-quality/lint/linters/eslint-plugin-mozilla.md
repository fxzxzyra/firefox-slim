# Mozilla ESLint Plugin

## Rules

The plugin implements the following rules:

```{toctree}
:glob: true
:maxdepth: 1

eslint-plugin-mozilla/rules/*
```

## Tests

Run the plugin's Jest suite from the source root. Most rules use ESLint's
`RuleTester` to check valid and invalid code and the output of automatic fixes.

```shell
./mach npm --prefix tools/lint/eslint/eslint-plugin-mozilla ci
./mach npm --prefix tools/lint/eslint/eslint-plugin-mozilla test
```
