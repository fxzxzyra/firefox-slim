/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

"use strict";

/* globals require, __dirname, process */

const fs = require("fs");
const path = require("path");
const { isIP } = require("net");
const { domainToASCII } = require("url");
const sourcePacket = path.join(__dirname, "../../xpcshell/dns-packet");
const dnsPacket = require(
  fs.existsSync(sourcePacket)
    ? sourcePacket
    : path.join(__dirname, "dns_packet")
);
const port = Number(process.argv[2]);
const alpn = process.argv[3];
if (
  !Number.isInteger(port) ||
  port < 1 ||
  port > 65535 ||
  !["h2", "h3"].includes(alpn)
) {
  throw new Error("Expected a test server port and h2 or h3 protocol");
}
const hosts = [
  ...new Set(
    JSON.parse(fs.readFileSync(0, "utf8"))
      .filter(host => !isIP(host.replace(/^\[|\]$/g, "")))
      .map(host => domainToASCII(host).toLowerCase())
  ),
];
if (hosts.some(host => !host)) {
  throw new Error("Invalid test server hostname");
}
const records = hosts.map(host => [
  host,
  Array.from(
    dnsPacket.encode({
      type: "response",
      id: 1,
      flags: 0,
      questions: [],
      answers: [
        {
          name: host,
          type: "HTTPS",
          ttl: 55,
          class: "IN",
          data: {
            priority: 1,
            name: host,
            values: [
              { key: "alpn", value: [alpn] },
              { key: "port", value: port },
              { key: "ipv4hint", value: ["127.0.0.1"] },
            ],
          },
        },
      ],
    })
  ),
]);
process.stdout.write(JSON.stringify(records));
