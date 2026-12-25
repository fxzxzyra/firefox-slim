/* Any copyright is dedicated to the Public Domain.
   http://creativecommons.org/publicdomain/zero/1.0/ */

"use strict";

self.onmessage = async () => {
  try {
    const status = await navigator.permissions.query({ name: "geolocation" });
    status.onchange = () => self.postMessage({ state: status.state });
    self.postMessage({ state: status.state });
  } catch (error) {
    self.postMessage({ error: String(error) });
  }
};
