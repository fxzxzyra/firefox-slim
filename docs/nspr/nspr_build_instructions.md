# NSPR build instructions

For Firefox builds, see {doc}`platforms`. To build the bundled NSPR
sources separately on x86-64 Linux, start at the Firefox source root
with a C compiler and GNU Make installed.

```sh
src="$PWD/third_party/nspr"
build=$(mktemp -d)
cd "$build"
"$src/configure" --enable-64bit
make
```

(configure-options)=

## Configure options

Use `"$src/configure" --help` to list the options for this checkout.

(disable-debug-enable-optimize)=

### --disable-debug --enable-optimize

For an optimized build without debug checks, pass both options to
`configure` in a fresh build directory.

### --enable-64bit

Select the 64-bit ABI for the standalone Linux build.

(makefile-targets)=

## Makefile targets

Run `make` in the build directory to build the libraries. Run
`make -C pr/tests` there to compile the runtime test programs.

(running-the-test-programs)=

## Running the test programs

See {doc}`running_nspr_tests` for the test driver and result interpretation.
