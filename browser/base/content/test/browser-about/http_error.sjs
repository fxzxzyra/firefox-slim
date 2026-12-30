/* Any copyright is dedicated to the Public Domain.
 * http://creativecommons.org/publicdomain/zero/1.0/ */

"use strict";

function handleRequest(request, response) {
  const [status, length] = request.queryString.split("&");
  const messages = {
    400: "Bad Request",
    404: "Not Found",
    500: "Internal Server Error",
    503: "Service Unavailable",
  };
  response.setStatusLine(request.httpVersion, Number(status), messages[status]);
  if (status == "404" || status == "500") {
    response.setHeader("Content-Type", "application/octet-stream", false);
  } else if (length == "0" || length == "100") {
    response.setHeader("Content-Length", length, false);
  }
}
