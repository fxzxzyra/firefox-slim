# Overview

'safebrowsing.proto' is modified from [1] with the following changes:

- Added "package mozilla.safebrowsing;"
- Added more threatHit information

##################################
  // Client-reported identification.
  optional ClientInfo client_info = 5;

  // Details about the user that encountered the threat.
  message UserInfo {
    // The UN M.49 region code associated with the user's location.
    optional string region_code = 1;

    // Unique ID stable over a week or two
    optional bytes user_id = 2;
  }

  // Details about the user that encountered the threat.
  optional UserInfo user_info = 6;
####################################

to avoid naming pollution. We use this source file along with protobuf compiler (protoc) to generate safebrowsing.pb.h/cc for safebrowsing v4 update and hash completion.

'safebrowsing_v5.proto' is based on [5] with below adjustments.

- Change the package namespace to 'mozilla.safebrowsing.v5'
- Remove unnecessary imports and annotations.
- Remove unnecessary options.
- Replace the google.protobuf.Duration with a local Duration message with the
  same format.
- Remove the service section that is not used in Gecko.
- Add option to enable optimization for the lite runtime.

The safebrowsing_v5.patch captures all changes to the safebrowsing_v5.proto.

# Update

1. Update the upstream protocol files from [2] and [5], preserving the local
   changes described above and captured in safebrowsing_v5.patch.
2. From the top source directory, regenerate the C++ files with the protoc
   version selected by modules/protobuf/moz.yaml:

$ ./mach python modules/protobuf/scripts/generate_files.py

The same script runs when protobuf is vendored. It updates both protocol
versions in this directory along with the other retained protobuf consumers.

[1] https://chromium.googlesource.com/chromium/src.git/+/9c4485f1ce7cac7ae82f7a4ae36ccc663afe806c/components/safe_browsing_db/safebrowsing.proto
[2] https://chromium.googlesource.com/chromium/src.git/+/master/components/safe_browsing_db/safebrowsing.proto
[5] https://github.com/googleapis/googleapis/blob/master/google/security/safebrowsing/v5/safebrowsing.proto
