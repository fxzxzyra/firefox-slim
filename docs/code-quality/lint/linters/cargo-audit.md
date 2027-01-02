# cargo-audit

[cargo-audit](https://crates.io/crates/cargo-audit) checks the workspace
`Cargo.lock` against the RustSec advisory database.

## Run Locally

```shell
./mach lint --linter cargo-audit Cargo.lock
```

Mozlint checks the installed tool against the
{searchfox}`pinned version <tools/lint/cargo-audit/cargo-audit_version.txt>`.
The advisory database changes independently of the lockfile.

## Sources

- {searchfox}`Configuration (YAML) <tools/lint/cargo-audit.yml>`
- {searchfox}`Source <tools/lint/cargo-audit/__init__.py>`
