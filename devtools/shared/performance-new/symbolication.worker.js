/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this file,
 * You can obtain one at http://mozilla.org/MPL/2.0/. */

// FIXME: This file is currently not covered by TypeScript, there is no "@ts-check" comment.
// We should fix this once we know how to deal with the module imports below.
// (Maybe once Firefox supports worker module? Bug 1247687)

"use strict";

/* import-globals-from profiler_get_symbols.js */
importScripts(
  "resource://devtools/shared/performance-new/profiler_get_symbols.js"
);

/**
 * @typedef {import("perf").SymbolicationWorkerInitialMessage} SymbolicationWorkerInitialMessage
 * @typedef {import("perf").FileHandle} FileHandle
 * @typedef {Pick<import("perf").Library, "debugName" | "breakpadId">} LibraryInfo
 */

// This worker uses the wasm module that was generated from https://github.com/mstange/profiler-get-symbols.
// See profiler_get_symbols.js for more information.
//
// The worker instantiates the module, reads the binary into wasm memory, runs
// the wasm code, and returns the symbol table or an error. Then it shuts down
// itself.

/* eslint camelcase: 0*/
const { getCompactSymbolTable, queryAPI } = wasm_bindgen;

// Returns a plain object that is Structured Cloneable and has name and
// message properties.
function createPlainErrorObject(e) {
  // Regular errors: just rewrap the object.
  // eslint-disable-next-line no-shadow
  const { name, message, fileName, lineNumber } = e;
  return { name, message, fileName, lineNumber };
}

// The WASM bindings use these callbacks to find and read trusted library files.
class FileAndPathHelper {
  constructor(libInfoMap, objdirs) {
    this._libInfoMap = libInfoMap;
    this._objdirs = objdirs;
  }

  /** @param {LibraryInfo} libraryInfo */
  _getLibrary({ debugName, breakpadId }) {
    const lib = this._libInfoMap.get(`${debugName}:${breakpadId}`);
    if (!lib) {
      throw new Error(
        `Could not find the library for "${debugName}", "${breakpadId}".`
      );
    }
    return lib;
  }

  /** @param {string} filename */
  _getObjdirPaths(filename) {
    const paths = [];
    for (const objdir of this._objdirs) {
      try {
        paths.push(PathUtils.join(objdir, "dist", "bin", filename));
        paths.push(PathUtils.join(objdir, filename));
      } catch {
        // Ignore invalid object directories from preferences.
      }
    }
    return paths;
  }

  /** @param {LibraryInfo} libraryInfo */
  getCandidatePathsForDebugFile(libraryInfo) {
    const lib = this._getLibrary(libraryInfo);
    // Prefer local build artifacts, as the installed binary may be stripped.
    return [...this._getObjdirPaths(lib.name), lib.path];
  }

  /** @param {LibraryInfo} libraryInfo */
  getCandidatePathsForBinary(libraryInfo) {
    const lib = this._getLibrary(libraryInfo);
    // For disassembly, prefer the actual binary used during profiling.
    return [lib.path, ...this._getObjdirPaths(lib.name)];
  }

  /**
   * Asynchronously prepare the file at `path` for synchronous reading.
   * This method is called by wasm code (via the bindings).
   *
   * @param {string} path
   * @returns {Promise<FileHandle>}
   */
  async readFile(path) {
    const info = await IOUtils.stat(path);
    if (info.type === "directory") {
      throw new Error(`Path "${path}" is a directory.`);
    }

    return IOUtils.openFileForSyncReading(path);
  }
}

/** @param {MessageEvent<SymbolicationWorkerInitialMessage>} e */
onmessage = async e => {
  try {
    const { request, libInfoMap, objdirs, module } = e.data;

    if (!(module instanceof WebAssembly.Module)) {
      throw new Error("invalid WebAssembly module");
    }

    // Instantiate the WASM module.
    await wasm_bindgen(module);

    const helper = new FileAndPathHelper(libInfoMap, objdirs);

    switch (request.type) {
      case "GET_SYMBOL_TABLE": {
        const { debugName, breakpadId } = request;
        const result = await getCompactSymbolTable(
          debugName,
          breakpadId,
          helper
        );
        postMessage(
          { result },
          result.map(r => r.buffer)
        );
        break;
      }
      case "QUERY_SYMBOLICATION_API": {
        const { path, requestJson } = request;
        const result = await queryAPI(path, requestJson, helper);
        postMessage({ result });
        break;
      }
      default:
        throw new Error(`Unexpected request type ${request.type}`);
    }
  } catch (error) {
    postMessage({ error: createPlainErrorObject(error) });
  }
  close();
};

onunhandledrejection = e => {
  // Unhandled rejections can happen if the WASM code throws a
  // "RuntimeError: unreachable executed" exception, which can happen
  // if the Rust code panics or runs out of memory.
  // These panics currently are not propagated to the promise reject
  // callback, see https://github.com/rustwasm/wasm-bindgen/issues/2724 .
  // Ideally, the Rust code should never panic and handle all error
  // cases gracefully.
  e.preventDefault();
  postMessage({ error: createPlainErrorObject(e.reason) });
};

// Catch any other unhandled errors, just to be sure.
onerror = e => {
  postMessage({ error: createPlainErrorObject(e) });
};
