{
  'targets': [
    {
      'target_name': 'test',
      'type': 'static_library',
      'include_dirs': ['', '%/usr/include'],
      'configurations': {'Release': {}},
      'defines': [
        'TEST_CC=<!(echo "$CC")',
        'TEST_CFLAGS=<!(echo "$CFLAGS")',
      ],
    },
  ],
}
