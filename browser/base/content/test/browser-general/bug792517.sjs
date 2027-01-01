/* Any copyright is dedicated to the Public Domain.
 * http://creativecommons.org/publicdomain/zero/1.0/
 */

function handleRequest(aRequest, aResponse) {
  aResponse.setStatusLine(aRequest.httpVersion, 200);
  aResponse.setHeader("Cache-Control", "no-store");
  if (
    aRequest.hasHeader("Cookie") &&
    aRequest.getHeader("Cookie").split(/;\s*/).includes("saveLinkPrivate=1")
  ) {
    aResponse.write("cookie-present");
  } else {
    aResponse.setHeader(
      "Set-Cookie",
      "saveLinkPrivate=1; Path=" + aRequest.path
    );
    aResponse.write("cookie-not-present");
  }
}
