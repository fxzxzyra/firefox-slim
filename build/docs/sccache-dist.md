(sccache-dist)=

# Distributed sccache (sccache-dist)

[sccache](https://github.com/mozilla/sccache) is a ccache-like tool written in
Rust by Mozilla and many contributors.

sccache-dist, its distributed variant, elevates this functionality by enabling
the distribution and caching of Rust compilations across multiple machines.
Please consider using sccache-dist when you have several machines
compiling Firefox on the same network.

The steps for setting up your machine as an sccache-dist server are detailed below.

In addition to improved security properties, distributed sccache offers
distribution and caching of rust compilation, so it should be an improvement
above and beyond what we see with icecc. Build clients and servers run on Linux.

## Steps for distributing a build as an sccache-dist client

Start by following the instructions at <https://github.com/mozilla/sccache/blob/master/docs/DistributedQuickstart.md#configure-a-client>
to configure your sccache distributed client.
A toolchain is packaged automatically and provided to the build server.
sccache 0.2.12 or above is recommended, and the auth section of your config
must read:

```
[dist.auth]
type = "mozilla"
```

- Add the following to your mozconfig:

  ```
  ac_add_options CCACHE=/path/to/home/.mozbuild/sccache/sccache
  ```

- When attempting to get your client running, the output of `sccache -s` should
  be consulted to confirm compilations are being distributed. To receive helpful
  logging from the local daemon in case they aren't, run
  `SCCACHE_NO_DAEMON=1 SCCACHE_START_SERVER=1 SCCACHE_LOG=sccache=trace path/to/sccache`
  in a terminal window separate from your build prior to building. *NOTE* use
  `RUST_LOG` instead of `SCCACHE_LOG` if your build of `sccache` does not
  include [pull request 822](https://github.com/mozilla/sccache/pull/822). (`sccache` binaries from
  `mach bootstrap` do include this PR.)

- Run `./mach build -j<value>` with an appropriately large `<value>`.
  `sccache --dist-status` should provide the number of cores available to you
  (or a message if you're not connected). In the future this will be integrated
  with the build system to automatically select an appropriate value.

This should be enough to distribute your build and replace your use of icecc.
Bear in mind there may be a few speedbumps, and please ensure your version of
sccache is current before investigating further. Please see the common questions
section below and ask for help if anything is preventing you from using it over
email (dev-builds), on slack in #sccache, or in #build on irc.

## Steps for setting up a server

Build servers must run linux and use bubblewrap 0.3.0+ for sandboxing of compile
processes. This requires a kernel 4.6 or greater, so Ubuntu 18+, RHEL 8, or
similar.

- Run `./mach bootstrap` or
  `./mach artifact toolchain --from-build linux64-sccache` to acquire a recent
  version of `sccache-dist`. Please use a `sccache-dist` binary acquired in
  this fashion to ensure compatibility with statically linked dependencies.

- The instructions at <https://github.com/mozilla/sccache/blob/master/docs/DistributedQuickstart.md#configure-a-build-server>
  should contain everything else required to configure and run the server.

  *NOTE* Port 10500 will be used by convention for builders.
  Please use port 10500 in the `public_addr` section of your builder config.

  Extra logging may be helpful when setting up a server. To enable logging,
  run your server with
  `sudo env SCCACHE_LOG=sccache=trace ~/.mozbuild/sccache/sccache-dist server --config ~/.config/sccache/server.conf`
  (or similar). *NOTE* `sudo` *must* come before setting environment variables
  for this to work. *NOTE* use `RUST_LOG` instead of `SCCACHE_LOG` if your
  build of `sccache` does not include [pull request 822](https://github.com/mozilla/sccache/pull/822). (`sccache` binaries from
  `mach bootstrap` do include this PR.)

## Common questions/considerations

- My build is still slow: scache-dist can only do so much with parts of the
  build that aren't able to be parallelized. To start debugging a slow build,
  ensure the "Successful distributed compilations" line in the output of
  `sccache -s` dominates other counts. For a full build, at least a 2-3x
  improvement should be observed.
- My build output is incomprehensible due to a flood of warnings: clang will
  treat some warnings differently when it's fed preprocessed code in a separate
  invocation (preprocessing occurs locally with sccache-dist). Adding
  `rewrite_includes_only = true` to the `dist` section of your client config
  will improve this; however, setting this will cause build failures with a
  commonly deployed version of `glibc`. This option will default to `true`
  once the fix is more widely available. Details of this fix can be found in
  [this patch](https://sourceware.org/ml/libc-alpha/2019-11/msg00431.html).
- My build fails with a message about incompatible versions of rustc between
  dependent crates: if you're using a custom toolchain, check that the packaged
  Rust compiler matches the compiler you're running locally.
