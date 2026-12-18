//========= Copyright Valve Corporation ============//
#pragma once

#include <stdint.h>
#include <string>

#include <sys/types.h>
#include <sys/stat.h>

extern bool BCreateDirectoryRecursive( const char *pchPath );
extern bool BCreateDirectory(const char* pchPath);
