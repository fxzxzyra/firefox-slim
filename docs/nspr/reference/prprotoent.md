# PRProtoEnt

Protocol entry returned by {doc}`pr_getprotobyname` and
{doc}`pr_getprotobynumber`.

## Syntax

```{code}
#include <prnetdb.h>

typedef struct PRProtoEnt {
  char *p_name;
  char **p_aliases;
  PRInt32 p_num;
} PRProtoEnt;
```

### Fields

The structure has the following fields:

`p_name`

: Pointer to official protocol name.

`p_aliases`

: Pointer to a pointer to a list of aliases. The list is terminated
  with a `NULL` entry.

`p_num`

: Protocol number.
