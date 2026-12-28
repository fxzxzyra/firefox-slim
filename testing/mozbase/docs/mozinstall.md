# {mod}`mozinstall` --- Install and uninstall Gecko-based applications

Use `mozinstall` to extract a Firefox tar or ZIP archive from a local
path or URL. The installer returns the top-level application directory.

## Simple example

```python
import tempfile

import mozinstall

with tempfile.TemporaryDirectory() as dest:
    folder = mozinstall.install("firefox.tar.xz", dest)
    binary = mozinstall.get_binary(folder, "firefox")
    print(binary)
    mozinstall.uninstall(folder)
```

## API Documentation

```{eval-rst}
.. automodule:: mozinstall
   :members: is_installer, install, get_binary, uninstall,
             InstallError, InvalidBinary, InvalidSource
```
