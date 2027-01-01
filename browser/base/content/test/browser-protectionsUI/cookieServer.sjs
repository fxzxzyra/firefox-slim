/* Any copyright is dedicated to the Public Domain.
 * http://creativecommons.org/publicdomain/zero/1.0/
 */

function handleRequest(request, response) {
  response.setStatusLine(request.httpVersion, 200);
  if (request.queryString && request.queryString.includes("type=partitioned")) {
    response.setHeader("Access-Control-Allow-Origin", "https://example.net");
    response.setHeader("Access-Control-Allow-Credentials", "true");
    response.setHeader(
      "Set-Cookie",
      "foopy=1; SameSite=None; Secure; Partitioned"
    );
  } else {
    response.setHeader("Set-Cookie", "foopy=1");
    response.write("cookie served");
  }
}
