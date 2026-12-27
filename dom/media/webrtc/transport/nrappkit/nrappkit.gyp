# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL was not distributed with this
# file, You can obtain one at http://mozilla.org/MPL/2.0/.
#
# nrappkit.gyp
#
#
{
  'targets' : [
      {
          'target_name' : 'nrappkit',
          'type' : 'static_library',

          'include_dirs' : [
              # EXTERNAL
              # INTERNAL
              '../../../../../third_party/nrappkit/src/event',
              '../../../../../third_party/nrappkit/src/log',
              '../../../../../third_party/nrappkit/src/port/generic/include',
              '../../../../../third_party/nrappkit/src/registry',
              '../../../../../third_party/nrappkit/src/share',
              '../../../../../third_party/nrappkit/src/stats',
              '../../../../../third_party/nrappkit/src/util',
              '../../../../../third_party/nrappkit/src/util/libekr',
          ],

          'sources' : [
              # libekr
              '../../../../../third_party/nrappkit/src/util/libekr/assoc.h',
              '../../../../../third_party/nrappkit/src/util/libekr/r_assoc.cpp',
              '../../../../../third_party/nrappkit/src/util/libekr/r_assoc.h',
              '../../../../../third_party/nrappkit/src/util/libekr/r_common.h',
              '../../../../../third_party/nrappkit/src/util/libekr/r_crc32.cpp',
              '../../../../../third_party/nrappkit/src/util/libekr/r_crc32.h',
              '../../../../../third_party/nrappkit/src/util/libekr/r_data.cpp',
              '../../../../../third_party/nrappkit/src/util/libekr/r_data.h',
              '../../../../../third_party/nrappkit/src/util/libekr/r_defaults.h',
              '../../../../../third_party/nrappkit/src/util/libekr/r_errors.cpp',
              '../../../../../third_party/nrappkit/src/util/libekr/r_errors.h',
              '../../../../../third_party/nrappkit/src/util/libekr/r_includes.h',
              '../../../../../third_party/nrappkit/src/util/libekr/r_macros.h',
              '../../../../../third_party/nrappkit/src/util/libekr/r_memory.h',
              '../../../../../third_party/nrappkit/src/util/libekr/r_time.cpp',
              '../../../../../third_party/nrappkit/src/util/libekr/r_time.h',
              '../../../../../third_party/nrappkit/src/util/libekr/r_types.h',

              # Utilities
              '../../../../../third_party/nrappkit/src/util/byteorder.cpp',
              '../../../../../third_party/nrappkit/src/util/byteorder.h',
              '../../../../../third_party/nrappkit/src/util/hex.cpp',
              '../../../../../third_party/nrappkit/src/util/hex.h',
              '../../../../../third_party/nrappkit/src/util/p_buf.cpp',
              '../../../../../third_party/nrappkit/src/util/p_buf.h',
              '../../../../../third_party/nrappkit/src/util/util.cpp',
              '../../../../../third_party/nrappkit/src/util/util.h',

              # Events
              '../../../../../third_party/nrappkit/src/event/async_timer.h',
              '../../../../../third_party/nrappkit/src/event/async_wait.h',

              # Logging
              '../../../../../third_party/nrappkit/src/log/r_log.cpp',
              '../../../../../third_party/nrappkit/src/log/r_log.h',

              # Registry
              '../../../../../third_party/nrappkit/src/registry/registry.cpp',
              '../../../../../third_party/nrappkit/src/registry/registry.h',
              '../../../../../third_party/nrappkit/src/registry/registry_int.h',
              '../../../../../third_party/nrappkit/src/registry/registry_local.cpp',
              '../../../../../third_party/nrappkit/src/registry/registrycb.cpp',
          ],

          'defines' : [
              'SANITY_CHECKS',
              'R_PLATFORM_INT_TYPES=<stdint.h>',
              'R_DEFINED_INT2=int16_t',
              'R_DEFINED_UINT2=uint16_t',
              'R_DEFINED_INT4=int32_t',
              'R_DEFINED_UINT4=uint32_t',
              'R_DEFINED_INT8=int64_t',
              'R_DEFINED_UINT8=uint64_t',
          ],

          'conditions' : [
              ## Linux
              [ 'OS == "linux"', {
                 'cflags_mozilla': [
                     '-Wall',
                     '-Wno-parentheses',
                     '-Wno-format',
                     '-Wno-format-security',
                 ],
                 'defines' : [
                     'LINUX',
                     'HAVE_LIBM=1',
                     'HAVE_STRDUP=1',
                     'HAVE_STRLCPY=1',
                     'HAVE_SYS_TIME_H=1',
                     'HAVE_VFPRINTF=1',
                     'NEW_STDIO'
                     'RETSIGTYPE=void',
                     'TIME_WITH_SYS_TIME_H=1',
                     'NO_REG_RPC=1',
                     '__UNUSED__=__attribute__((unused))',
                 ],

                 'include_dirs': [
                     '../../../../../third_party/nrappkit/src/port/linux/include'
                 ],
                 'sources': [
                      '../../../../../third_party/nrappkit/src/port/linux/include/csi_platform.h',
                 ],
              }]
          ]
      }]
}
