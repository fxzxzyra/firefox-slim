/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

/**
 * Utilities for looking up error configurations and resolving dynamic content.
 *
 * Some error configurations require runtime data (e.g., hostname, certificate
 * validity dates, connectivity status). This module provides resolver functions
 * that inject runtime context into static configurations.
 */

import {
  getErrorConfig,
  isErrorSupported,
} from "chrome://global/content/errors/error-registry.mjs";

/**
 * Resolve browser error signals to a canonical registry ID.
 *
 * @param {object} signals
 * @param {string} signals.errorCodeString - Raw error string from the security/network layer
 * @param {string} signals.gErrorCode - URL-derived error code (e= parameter)
 * @param {boolean} signals.noConnectivity - System has no network connectivity
 * @returns {string} Canonical registry ID.
 */
export function resolveErrorID({
  errorCodeString,
  gErrorCode,
  noConnectivity,
}) {
  // System state overrides.
  // Currently these are all network-related.
  if (noConnectivity) {
    return "NS_ERROR_OFFLINE";
  }

  // Default: use errorCodeString if it is set and registered. This value comes
  // from getFailedCertSecurityInfo() or getNetErrorInfo() and identifies the
  // specific error.
  if (errorCodeString && isErrorSupported(errorCodeString)) {
    return errorCodeString;
  }

  return isErrorSupported(gErrorCode) ? gErrorCode : "generic";
}

// Registry entries are shared across lookups. Resolve only this request.
function resolveArgs(args, l10nArgValues) {
  const resolved = { ...args };
  const values = {
    hostname: l10nArgValues.hostname,
    path: l10nArgValues.filePath,
    date: Date.now(),
    now: l10nArgValues.now ?? Date.now(),
    errorMessage: l10nArgValues.errorInfo?.errorMessage ?? "",
    errorCodeString: l10nArgValues.errorInfo?.errorCodeString ?? "",
    validHosts: l10nArgValues.domainMismatchNames ?? "",
    mitm: l10nArgValues.mitmName ?? "",
    responsestatus: l10nArgValues.errorInfo?.responseStatus ?? 0,
    responsestatustext: l10nArgValues.errorInfo?.responseStatusText ?? "",
  };

  for (const [key, value] of Object.entries(args)) {
    if (value === null || value === "") {
      resolved[key] = values[key];
    } else if (typeof value === "function") {
      resolved[key] = value(l10nArgValues);
    }
  }
  return resolved;
}

/**
 * Resolve l10n arguments by injecting runtime context.
 *
 * @param {object | null} l10nConfig - The l10n config with { dataL10nId, dataL10nArgs }
 * @param {object} l10nArgValues - Context from the environment during runtime (hostname, errorInfo, etc.)
 * @returns {object | null} Resolved l10n config with dataL10nArgs filled in
 */
export function resolveL10nArgs(l10nConfig, l10nArgValues) {
  if (!l10nConfig?.dataL10nArgs) {
    return l10nConfig;
  }

  const resolved = {
    ...l10nConfig,
    dataL10nArgs: resolveArgs(l10nConfig.dataL10nArgs, l10nArgValues),
  };
  if (typeof l10nConfig.dataL10nId === "function") {
    resolved.dataL10nId = l10nConfig.dataL10nId(l10nArgValues);
  }
  return resolved;
}

/**
 * Resolve an array of l10n arguments by injecting runtime context.
 *
 * @param {Array | null} l10nConfig - The l10n config(s) with { dataL10nId, dataL10nArgs }
 * @param {object} l10nArgValues - Context from the environment during runtime (hostname, errorInfo, etc.)
 * @returns {Array | null} Resolved l10n config with dataL10nArgs filled in
 */
export function resolveManyL10nArgs(l10nConfigs, l10nArgValues) {
  if (!l10nConfigs) {
    return null;
  }
  return l10nConfigs.map(config => resolveL10nArgs(config, l10nArgValues));
}

/**
 * Resolve the advanced section configuration.
 *
 * @param {object | null} advancedConfig - The advanced section config
 * @param {object} l10nArgValues - Context from the environment during runtime
 * @returns {object | null} Resolved advanced config
 */
export function resolveAdvancedConfig(advancedConfig, l10nArgValues) {
  if (!advancedConfig) {
    return null;
  }

  const resolved = { ...advancedConfig };
  ["whyDangerous", "whatCanYouDo", "learnMore"].forEach(key => {
    if (resolved[key]) {
      resolved[key] = resolveL10nArgs(advancedConfig[key], l10nArgValues);
    }
  });
  return resolved;
}

function resolveCustomNetError({ customNetError, errorCode }, l10nArgValues) {
  if (!customNetError) {
    return customNetError;
  }
  const resolved = { ...customNetError };
  if (typeof resolved.whatCanYouDoItems === "function") {
    resolved.whatCanYouDoItems = resolved.whatCanYouDoItems(l10nArgValues);
  }
  if (customNetError.whatCanYouDoL10nArgs) {
    resolved.whatCanYouDoL10nArgs = resolveArgs(
      customNetError.whatCanYouDoL10nArgs,
      l10nArgValues
    );
  }
  resolved.errorCode =
    l10nArgValues.errorInfo?.errorCodeString ||
    (customNetError.showErrorCode ? errorCode : null);
  return resolved;
}

/**
 * Get a fully resolved error configuration with runtime context applied.
 *
 * @param {string} id - The error id to look up
 * @param {object} l10nArgValues - Context from the environment during runtime { hostname, errorInfo, offline }
 * @returns {object} Fully resolved error configuration
 */
export function getResolvedErrorConfig(id, l10nArgValues) {
  const baseConfig = getErrorConfig(id);
  if (!baseConfig) {
    return {};
  }

  const introContentHandler = Array.isArray(baseConfig.introContent)
    ? resolveManyL10nArgs
    : resolveL10nArgs;
  return {
    ...baseConfig,
    introContent: introContentHandler(baseConfig.introContent, l10nArgValues),
    advanced: resolveAdvancedConfig(baseConfig.advanced, l10nArgValues),
    customNetError: resolveCustomNetError(baseConfig, l10nArgValues),
  };
}
