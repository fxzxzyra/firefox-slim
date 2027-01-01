# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL was not distributed with this
# file, You can obtain one at http://mozilla.org/MPL/2.0/.

# This label is shown next to a cookie origin in the cookies subview.
# It forms the end of the (imaginary) sentence "www.example.com [was] Allowed"
content-blocking-cookies-view-allowed-label =
    .value = Allowed
# This label is shown next to a cookie origin in the cookies subview.
# It forms the end of the (imaginary) sentence "www.example.com [was] Blocked"
content-blocking-cookies-view-blocked-label =
    .value = Blocked

# This label is shown next to a tracker origin in the list of blocked trackers
# when the same tracker was blocked on more than one page of the same site.
# Variables:
#   $count (Number): the number of pages the tracker was blocked on.
content-blocking-tracker-count = (×{ $count })

# Variables:
#   $domain (String): the domain of the site.
content-blocking-cookies-view-remove-button =
    .tooltiptext = Clear cookie exception for { $domain }

## Blocking and Not Blocking sub-views in the Protections Panel

protections-blocking-fingerprinters =
    .title = Fingerprinters Blocked
protections-blocking-cryptominers =
    .title = Cryptominers Blocked
protections-blocking-cookies-trackers =
    .title = Cross-Site Tracking Cookies Blocked
protections-blocking-cookies-third-party =
    .title = Third-Party Cookies Blocked
protections-blocking-cookies-all =
    .title = All Cookies Blocked
protections-blocking-cookies-unvisited =
    .title = Unvisited Site Cookies Blocked
protections-blocking-tracking-content =
    .title = Tracking Content Blocked
protections-blocking-social-media-trackers =
    .title = Social Media Trackers Blocked
protections-not-blocking-fingerprinters =
    .title = Not Blocking Fingerprinters
protections-not-blocking-cryptominers =
    .title = Not Blocking Cryptominers
protections-not-blocking-cookies-third-party =
    .title = Not Blocking Third-Party Cookies
protections-not-blocking-cookies-all =
    .title = Not Blocking Cookies
protections-not-blocking-cross-site-tracking-cookies =
    .title = Not Blocking Cross-Site Tracking Cookies
protections-not-blocking-tracking-content =
    .title = Not Blocking Tracking Content
protections-not-blocking-social-media-trackers =
    .title = Not Blocking Social Media Trackers
