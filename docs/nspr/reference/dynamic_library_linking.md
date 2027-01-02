# Dynamic Library Search

This section describes NSPR's programming interface to load, unload and
resolve symbols in dynamic libraries. It also provides a method by which
to condition symbols of statically linked code so that to other clients
it appears as though they are dynamically loaded.

(library-linking-types)=

## Library Linking Types

These data types are defined for dynamic library linking:

> - {doc}`prlibrary`
> - {doc}`prstaticlinktable`

(library-linking-functions)=

## Library Linking Functions

The library linking functions are:

> - {doc}`pr_setlibrarypath`
> - {doc}`pr_getlibrarypath`
> - {doc}`pr_getlibraryname`
> - {doc}`pr_freelibraryname`
> - {doc}`pr_loadlibrary`
> - {doc}`pr_unloadlibrary`
> - {doc}`pr_findsymbol`
> - {doc}`pr_findsymbolandlibrary`

(finding-symbols-defined-in-the-main-executable-program)=

### Finding Symbols Defined in the Main Executable Program

{doc}`pr_loadlibrary` cannot open a handle that references the main
executable program. (This is admittedly an omission that should be
fixed.) However, it is possible to look up symbols defined in the main
executable program as follows.

```{code}
PRLibrary *lib;
void *funcPtr;

funcPtr = PR_FindSymbolAndLibrary("FunctionName", &lib);
```

When {doc}`pr_findsymbolandlibrary` returns, `funcPtr` is the value of
the function pointer you want to look up, and the variable lib
references the main executable program. You can then call
{doc}`pr_findsymbol` on lib to look up other symbols defined in the main
program. Remember to call `PR_UnloadLibrary(lib)` to close the library
handle when you are done.

(platform-notes)=

## Platform Notes

### Dynamic Library Search Path

On Linux, `dlopen` treats a library name containing a slash as a path.
For a bare library name, the dynamic loader searches for the library.
See `dlopen(3)` for the search order and the role of `LD_LIBRARY_PATH`.

(exporting-symbols-from-the-main-executable-program)=

### Exporting Symbols from the Main Executable Program

To make global symbols in the main executable available to dynamically
loaded libraries, pass `-Wl,--export-dynamic` when linking the executable.
