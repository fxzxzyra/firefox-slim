# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL was not distributed with this
# file, You can obtain one at http://mozilla.org/MPL/2.0/.
#
# nrappkit.gyp
#
#
{
  'variables' : {
    'have_ethtool_cmd_speed_hi%': 1
  },
  'targets' : [
      {
          'target_name' : 'nicer',
          'type' : 'static_library',

          'include_dirs' : [
              ## EXTERNAL
              # nrappkit
              '../../../../../third_party/nrappkit/src/event',
              '../../../../../third_party/nrappkit/src/log',
              '../../../../../third_party/nrappkit/src/registry',
              '../../../../../third_party/nrappkit/src/share',
              '../../../../../third_party/nrappkit/src/util',
              '../../../../../third_party/nrappkit/src/util/libekr',
              '../../../../../third_party/nrappkit/src/port/generic/include',

              # INTERNAL
              "../../../../../third_party/nICEr/src/crypto",
              "../../../../../third_party/nICEr/src/ice",
              "../../../../../third_party/nICEr/src/net",
              "../../../../../third_party/nICEr/src/stun",
              "../../../../../third_party/nICEr/src/util",
          ],

          'sources' : [
                # Crypto
                "../../../../../third_party/nICEr/src/crypto/nr_crypto.cpp",
                "../../../../../third_party/nICEr/src/crypto/nr_crypto.h",

                # ICE
                "../../../../../third_party/nICEr/src/ice/ice_candidate.cpp",
                "../../../../../third_party/nICEr/src/ice/ice_candidate.h",
                "../../../../../third_party/nICEr/src/ice/ice_candidate_pair.cpp",
                "../../../../../third_party/nICEr/src/ice/ice_candidate_pair.h",
                "../../../../../third_party/nICEr/src/ice/ice_codeword.h",
                "../../../../../third_party/nICEr/src/ice/ice_component.cpp",
                "../../../../../third_party/nICEr/src/ice/ice_component.h",
                "../../../../../third_party/nICEr/src/ice/ice_ctx.cpp",
                "../../../../../third_party/nICEr/src/ice/ice_ctx.h",
                "../../../../../third_party/nICEr/src/ice/ice_handler.h",
                "../../../../../third_party/nICEr/src/ice/ice_media_stream.cpp",
                "../../../../../third_party/nICEr/src/ice/ice_media_stream.h",
                "../../../../../third_party/nICEr/src/ice/ice_parser.cpp",
                "../../../../../third_party/nICEr/src/ice/ice_peer_ctx.cpp",
                "../../../../../third_party/nICEr/src/ice/ice_peer_ctx.h",
                "../../../../../third_party/nICEr/src/ice/ice_reg.h",
                "../../../../../third_party/nICEr/src/ice/ice_socket.cpp",
                "../../../../../third_party/nICEr/src/ice/ice_socket.h",

                # Net
                "../../../../../third_party/nICEr/src/net/nr_resolver.cpp",
                "../../../../../third_party/nICEr/src/net/nr_resolver.h",
                "../../../../../third_party/nICEr/src/net/nr_socket.cpp",
                "../../../../../third_party/nICEr/src/net/nr_socket.h",
                "../../../../../third_party/nICEr/src/net/nr_socket_local.h",
                "../../../../../third_party/nICEr/src/net/nr_socket_multi_tcp.cpp",
                "../../../../../third_party/nICEr/src/net/nr_socket_multi_tcp.h",
                "../../../../../third_party/nICEr/src/net/transport_addr.cpp",
                "../../../../../third_party/nICEr/src/net/transport_addr.h",
                "../../../../../third_party/nICEr/src/net/local_addr.cpp",
                "../../../../../third_party/nICEr/src/net/local_addr.h",
                "../../../../../third_party/nICEr/src/net/nr_interface_prioritizer.cpp",
                "../../../../../third_party/nICEr/src/net/nr_interface_prioritizer.h",

                # STUN
                "../../../../../third_party/nICEr/src/stun/addrs.cpp",
                "../../../../../third_party/nICEr/src/stun/addrs.h",
                "../../../../../third_party/nICEr/src/stun/addrs-bsd.cpp",
                "../../../../../third_party/nICEr/src/stun/addrs-bsd.h",
                "../../../../../third_party/nICEr/src/stun/addrs-netlink.cpp",
                "../../../../../third_party/nICEr/src/stun/addrs-netlink.h",
                "../../../../../third_party/nICEr/src/stun/addrs-netlink-wireless.cpp",
                "../../../../../third_party/nICEr/src/stun/addrs-win32.cpp",
                "../../../../../third_party/nICEr/src/stun/addrs-win32.h",
                "../../../../../third_party/nICEr/src/stun/nr_socket_turn.cpp",
                "../../../../../third_party/nICEr/src/stun/nr_socket_turn.h",
                "../../../../../third_party/nICEr/src/stun/nr_socket_buffered_stun.cpp",
                "../../../../../third_party/nICEr/src/stun/nr_socket_buffered_stun.h",
                "../../../../../third_party/nICEr/src/stun/stun.h",
                "../../../../../third_party/nICEr/src/stun/stun_build.cpp",
                "../../../../../third_party/nICEr/src/stun/stun_build.h",
                "../../../../../third_party/nICEr/src/stun/stun_client_ctx.cpp",
                "../../../../../third_party/nICEr/src/stun/stun_client_ctx.h",
                "../../../../../third_party/nICEr/src/stun/stun_codec.cpp",
                "../../../../../third_party/nICEr/src/stun/stun_codec.h",
                "../../../../../third_party/nICEr/src/stun/stun_hint.cpp",
                "../../../../../third_party/nICEr/src/stun/stun_hint.h",
                "../../../../../third_party/nICEr/src/stun/stun_msg.cpp",
                "../../../../../third_party/nICEr/src/stun/stun_msg.h",
                "../../../../../third_party/nICEr/src/stun/stun_proc.cpp",
                "../../../../../third_party/nICEr/src/stun/stun_proc.h",
                "../../../../../third_party/nICEr/src/stun/stun_reg.h",
                "../../../../../third_party/nICEr/src/stun/stun_server_ctx.cpp",
                "../../../../../third_party/nICEr/src/stun/stun_server_ctx.h",
                "../../../../../third_party/nICEr/src/stun/stun_util.cpp",
                "../../../../../third_party/nICEr/src/stun/stun_util.h",
                "../../../../../third_party/nICEr/src/stun/turn_client_ctx.cpp",
                "../../../../../third_party/nICEr/src/stun/turn_client_ctx.h",

                # Util
                "../../../../../third_party/nICEr/src/util/ice_util.cpp",
                "../../../../../third_party/nICEr/src/util/ice_util.h",


          ],

          'defines' : [
              'SANITY_CHECKS',
              'USE_RFC_3489_BACKWARDS_COMPATIBLE',
              'USE_STUN_PEDANTIC',
              'NR_SOCKET_IS_VOID_PTR',
              'restrict=',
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
                     '__UNUSED__=__attribute__((unused))',
                 ],

                 'include_dirs': [
                     '../../../../../third_party/nrappkit/src/port/linux/include'
                 ],

                 'sources': [
                 ],
             }],
             ['have_ethtool_cmd_speed_hi==0', {
               'defines': [
                  "DONT_HAVE_ETHTOOL_SPEED_HI",
               ]
             }],
        # libFuzzer instrumentation is not compatible with TSan.
        # See also the comment in build/moz.configure/toolchain.configure.
        ['(libfuzzer == 1) and (tsan == 0) and (libfuzzer_fuzzer_no_link_flag == 1)', {
          'cflags_mozilla': [
            '-fsanitize=fuzzer-no-link'
         ],
        }],
        ['(libfuzzer == 1) and (tsan == 0) and (libfuzzer_fuzzer_no_link_flag == 0)', {
          'cflags_mozilla': [
            '-fsanitize-coverage=trace-pc-guard,trace-cmp'
         ],
        }],
          ],
      }]
}
