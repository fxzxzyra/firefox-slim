# Rustfmt

[rustfmt](https://github.com/rust-lang/rustfmt) is the tool for Rust coding style.

## Run Locally

Check formatting without changing the source, or use `mach format` to
apply the changes.

```shell
./mach lint --linter rustfmt path/to/file.rs
./mach format --linter rustfmt path/to/file.rs
```

## Configuration

The linter checks Rust files throughout the tree except for the paths
excluded in {searchfox}`rustfmt.yml <tools/lint/rustfmt.yml>`.
Set `RUSTFMT` to select a specific executable.

## Sources

- {searchfox}`Configuration (YAML) <tools/lint/rustfmt.yml>`
- {searchfox}`Source <tools/lint/rust/__init__.py>`
