/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

import { XPCOMUtils } from "resource://gre/modules/XPCOMUtils.sys.mjs";

const lazy = {};
XPCOMUtils.defineLazyServiceGetter(
  lazy,
  "sdr",
  "@mozilla.org/security/sdr;1",
  Ci.nsISecretDecoderRing
);

export const ProxyCredentials = {
  _pending: Promise.resolve(),

  get path() {
    return PathUtils.join(PathUtils.profileDir, "proxy-credentials.json");
  },

  _key(channel, authInfo) {
    if (
      !Services.prefs.getBoolPref("network.proxy.autologin") ||
      !(authInfo.flags & Ci.nsIAuthInformation.AUTH_PROXY) ||
      channel.loadInfo.originAttributes.privateBrowsingId ||
      !channel.proxyInfo
    ) {
      return null;
    }
    const { type, host, port } = channel.proxyInfo;
    return JSON.stringify([
      type,
      host,
      port,
      authInfo.realm,
      authInfo.authenticationScheme,
      authInfo.flags & Ci.nsIAuthInformation.ONLY_PASSWORD
        ? authInfo.username
        : "",
    ]);
  },

  _run(task) {
    const pending = this._pending.then(task);
    this._pending = pending.catch(() => {});
    return pending;
  },

  async _read() {
    let data;
    try {
      data = await IOUtils.readJSON(this.path);
    } catch (error) {
      if (error.name === "NotFoundError") {
        return { version: 1, credentials: {} };
      }
      throw error;
    }
    if (
      data.version !== 1 ||
      !data.credentials ||
      typeof data.credentials !== "object" ||
      Array.isArray(data.credentials)
    ) {
      throw new Error("Unsupported proxy credential store");
    }
    return data;
  },

  async fill(channel, authInfo) {
    const key = this._key(channel, authInfo);
    if (!key) {
      return false;
    }
    return this._run(async () => {
      const data = await this._read();
      if (authInfo.flags & Ci.nsIAuthInformation.PREVIOUS_FAILED) {
        if (key in data.credentials) {
          delete data.credentials[key];
          await IOUtils.writeJSON(this.path, data, {
            tmpPath: this.path + ".tmp",
          });
          Services.obs.notifyObservers(null, "proxy-credentials-removed");
        }
        return false;
      }
      if (!data.credentials[key]) {
        return false;
      }
      const [plaintext] = await lazy.sdr.asyncDecryptStrings([
        data.credentials[key],
      ]);
      const { username, password, domain } = JSON.parse(plaintext);
      if (
        [username, password, domain].some(value => typeof value !== "string")
      ) {
        throw new Error("Invalid proxy credentials");
      }
      if (!(authInfo.flags & Ci.nsIAuthInformation.ONLY_PASSWORD)) {
        authInfo.username = username;
      }
      if (authInfo.flags & Ci.nsIAuthInformation.NEED_DOMAIN) {
        authInfo.domain = domain;
      }
      authInfo.password = password;
      return true;
    });
  },

  async save(channel, authInfo) {
    const key = this._key(channel, authInfo);
    if (!key) {
      return;
    }
    const { username, password, domain } = authInfo;
    await this._run(async () => {
      const data = await this._read();
      const [ciphertext] = await lazy.sdr.asyncEncryptStrings([
        JSON.stringify({ username, password, domain, modifiedAt: Date.now() }),
      ]);
      data.credentials[key] = ciphertext;
      await IOUtils.writeJSON(this.path, data, { tmpPath: this.path + ".tmp" });
    });
  },

  clear({ since = 0 } = {}) {
    return this._run(async () => {
      const cutoff = new Date(since).getTime();
      if (!Number.isFinite(cutoff)) {
        throw new TypeError("Invalid credential removal date");
      }
      if (cutoff === 0) {
        await IOUtils.remove(this.path, { ignoreAbsent: true });
        Services.obs.notifyObservers(null, "proxy-credentials-removed");
        return;
      }
      const data = await this._read();
      const entries = Object.entries(data.credentials);
      if (!entries.length) {
        return;
      }
      const plaintexts = await lazy.sdr.asyncDecryptStrings(
        entries.map(([, ciphertext]) => ciphertext)
      );
      const keys = plaintexts.flatMap((plaintext, index) => {
        const { modifiedAt } = JSON.parse(plaintext);
        // Records predating timestamps are retained during bounded removals.
        return Number.isFinite(modifiedAt) && modifiedAt >= cutoff
          ? [entries[index][0]]
          : [];
      });
      if (keys.length) {
        for (const key of keys) {
          delete data.credentials[key];
        }
        await IOUtils.writeJSON(this.path, data, {
          tmpPath: this.path + ".tmp",
        });
        Services.obs.notifyObservers(null, "proxy-credentials-removed");
      }
    });
  },
};
