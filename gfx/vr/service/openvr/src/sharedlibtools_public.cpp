//========= Copyright Valve Corporation ============//
#include "sharedlibtools_public.h"
#include <string.h>

#if defined(POSIX)
#  include <dlfcn.h>
#endif

SharedLibHandle SharedLib_Load( const char *pchPath )
{
#if defined(POSIX)
  return (SharedLibHandle)dlopen(pchPath, RTLD_LOCAL | RTLD_NOW);
#endif
}

void *SharedLib_GetFunction( SharedLibHandle lib, const char *pchFunctionName)
{
#if defined(POSIX)
  return dlsym(lib, pchFunctionName);
#endif
}


void SharedLib_Unload( SharedLibHandle lib )
{
	if ( !lib )
		return;
#if defined(POSIX)
        dlclose(lib);
#endif
}
