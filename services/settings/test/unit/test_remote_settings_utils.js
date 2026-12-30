const BinaryOutputStream = Components.Constructor(
  "@mozilla.org/binaryoutputstream;1",
  "nsIBinaryOutputStream",
  "setOutputStream"
);

const server = new HttpServer();
server.start(-1);
registerCleanupFunction(() => server.stop(() => {}));
const SERVER_BASE_URL = `http://localhost:${server.identity.primaryPort}`;

const proxyServer = new HttpServer();
proxyServer.identity.add("http", "localhost", server.identity.primaryPort);
proxyServer.start(-1);
registerCleanupFunction(() => proxyServer.stop(() => {}));
const PROXY_PORT = proxyServer.identity.primaryPort;

// A sequence of bytes that would become garbage if it were to be read as UTF-8:
// - 0xEF 0xBB 0xBF is a byte order mark.
// - 0xC0 on its own is invalid (it's the first byte of a 2-byte encoding).
const INVALID_UTF_8_BYTES = [0xef, 0xbb, 0xbf, 0xc0];

let originCount = 0;
server.registerPathHandler("/binary.dat", (request, response) => {
  originCount++;
  response.setHeader("Cache-Control", "no-store");
  response.setStatusLine(null, 201, "StatusLineHere");
  response.setHeader("headerName", "HeaderValue: HeaderValueEnd");
  let binaryOut = new BinaryOutputStream(response.bodyOutputStream);
  binaryOut.writeByteArray(INVALID_UTF_8_BYTES);
});

// HTTPS requests are proxied with CONNECT, but our test server is HTTP,
// which means that the proxy will receive GET http://localhost:port.
var proxiedCount = 0;
proxyServer.registerPrefixHandler("/", (request, response) => {
  ++proxiedCount;
  Assert.equal(request.path, "/binary.dat", `Proxy request ${proxiedCount}`);
  // Close connection without sending any response.
  response.seizePower();
  response.finish();
});

add_task(async function test_utils_fetch_binary() {
  let res = await Utils.fetch(`${SERVER_BASE_URL}/binary.dat`);

  Assert.equal(res.status, 201, "res.status");
  Assert.equal(res.statusText, "StatusLineHere", "res.statusText");
  Assert.equal(
    res.headers.get("headerName"),
    "HeaderValue: HeaderValueEnd",
    "Utils.fetch should return the header"
  );

  Assert.deepEqual(
    Array.from(new Uint8Array(await res.arrayBuffer())),
    INVALID_UTF_8_BYTES,
    "Binary response body should be returned as is"
  );
});

add_task(async function test_utils_fetch_binary_as_text() {
  let res = await Utils.fetch(`${SERVER_BASE_URL}/binary.dat`);
  Assert.deepEqual(
    Array.from(await res.text(), c => c.charCodeAt(0)),
    [65533],
    "Interpreted as UTF-8, the response becomes garbage"
  );
});

add_task(async function test_utils_fetch_binary_as_json() {
  let res = await Utils.fetch(`${SERVER_BASE_URL}/binary.dat`);
  await Assert.rejects(
    res.json(),
    error => error.name == "SyntaxError",
    "Binary data is invalid JSON"
  );
});

add_task(async function test_utils_fetch_has_conservative() {
  let channelPromise = TestUtils.topicObserved("http-on-modify-request");
  await Utils.fetch(`${SERVER_BASE_URL}/binary.dat`);

  let channel = (await channelPromise)[0].QueryInterface(Ci.nsIHttpChannel);

  Assert.equal(channel.URI.spec, `${SERVER_BASE_URL}/binary.dat`, "URL OK");

  let internalChannel = channel.QueryInterface(Ci.nsIHttpChannelInternal);
  Assert.ok(internalChannel.beConservative, "beConservative flag is set");
});

add_task(async function test_utils_fetch_with_bad_proxy() {
  const pps = Cc["@mozilla.org/network/protocol-proxy-service;1"].getService(
    Ci.nsIProtocolProxyService
  );
  const url = SERVER_BASE_URL + "/binary.dat";
  const filter = {
    applyFilter(uri, defaultProxy, callback) {
      callback.onProxyFilterResult(
        uri.spec == url
          ? pps.newProxyInfo(
              "http",
              "127.0.0.1",
              PROXY_PORT,
              "",
              "",
              0,
              0,
              null
            )
          : defaultProxy
      );
    },
  };
  const pref = "network.proxy.allow_hijacking_localhost";
  Services.prefs.setBoolPref(pref, true);
  const before = originCount;
  pps.registerFilter(filter, 0);
  try {
    await Assert.rejects(Utils.fetch(url), error => error.name == "TypeError");
    Assert.greater(proxiedCount, 0, "The request reached the proxy");
    Assert.equal(originCount, before, "No direct fallback after proxy failure");
  } finally {
    pps.unregisterFilter(filter);
    Services.prefs.clearUserPref(pref);
  }
  const response = await Utils.fetch(url);
  Assert.equal(originCount, before + 1);
  Assert.equal(
    response.status,
    201,
    "The origin is reachable without the filter"
  );
});

function writeServerInfo(response, baseURL) {
  response.setHeader("Content-Type", "application/json; charset=UTF-8");
  response.write(
    JSON.stringify({ capabilities: { attachments: { base_url: baseURL } } })
  );
}

function setAttachmentServer(path, baseURL) {
  Services.prefs.setStringPref(
    "services.settings.server",
    SERVER_BASE_URL + path
  );
  server.registerPathHandler(path + "/", (request, response) => {
    writeServerInfo(response, baseURL);
  });
}

add_task(async function test_base_attachment_url_depends_on_server() {
  setAttachmentServer("/v1", "https://first.example.org/");
  Assert.equal(await Utils.baseAttachmentsURL(), "https://first.example.org/");

  setAttachmentServer("/v2", "https://second.example.org/");
  Assert.equal(await Utils.baseAttachmentsURL(), "https://second.example.org/");
});

add_task(async function test_base_attachment_url_reads_from_prefs() {
  // There is no handler for this server. Only the cached URL can succeed.
  Services.prefs.setStringPref(
    "services.settings.server",
    SERVER_BASE_URL + "/cached"
  );
  Services.prefs.setStringPref(
    "services.settings.base_attachments_url",
    `${Utils.SERVER_URL}|https://other/`
  );
  Assert.equal(await Utils.baseAttachmentsURL(), "https://other/");
});

add_task(async function test_base_attachment_url_is_robust_to_bad_saved_data() {
  setAttachmentServer("/bad-cache", "https://cdn.example.org/");

  for (const badValue of [
    "",
    "|",
    Utils.SERVER_URL,
    `${Utils.SERVER_URL}|https://other`, // Missing trailing slash.
    `${Utils.SERVER_URL}|https://other/path`, // Missing trailing slash.
  ]) {
    Services.prefs.setStringPref(
      "services.settings.base_attachments_url",
      badValue
    );
    Assert.equal(
      await Utils.baseAttachmentsURL(),
      "https://cdn.example.org/",
      "Invalid cache entries are replaced with the server URL"
    );
  }
});

add_task(async function test_base_attachment_url_does_not_retry_by_default() {
  Services.prefs.clearUserPref("services.settings.base_attachments_url");
  Services.prefs.setStringPref(
    "services.settings.server",
    SERVER_BASE_URL + "/v1"
  );
  let requests = 0;
  server.registerPathHandler("/v1/", (request, response) => {
    requests++;
    response.setStatusLine(null, 503, "Service Unavailable");
  });
  await Assert.rejects(
    Utils.baseAttachmentsURL({ retryWaitMsec: 10 }),
    error => error.name == "Error"
  );
  Assert.equal(requests, 1);
});

add_task(async function test_base_attachment_url_can_retry() {
  Services.prefs.clearUserPref("services.settings.base_attachments_url");
  Services.prefs.setStringPref(
    "services.settings.server",
    SERVER_BASE_URL + "/v1"
  );
  let requests = 0;
  server.registerPathHandler("/v1/", (request, response) => {
    requests++;
    if (requests < 4) {
      response.setStatusLine(null, 503, "Service Unavailable");
      return;
    }

    writeServerInfo(response, "https://cdn.example.org/");
  });
  Assert.equal(
    await Utils.baseAttachmentsURL({ retries: 3, retryWaitMsec: 10 }),
    "https://cdn.example.org/"
  );
  Assert.equal(requests, 4);
});
