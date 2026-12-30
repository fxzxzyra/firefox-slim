/* Any copyright is dedicated to the Public Domain.
 * http://creativecommons.org/publicdomain/zero/1.0/ */

"use strict";

/* Shorthand constructors to construct an nsI(Local)File and zip reader: */
const LocalFile = new Components.Constructor(
  "@mozilla.org/file/local;1",
  Ci.nsIFile,
  "initWithPath"
);
const ZipReader = new Components.Constructor(
  "@mozilla.org/libjar/zip-reader;1",
  "nsIZipReader",
  "open"
);

var { PerfTestHelpers } = ChromeUtils.importESModule(
  "resource://testing-common/PerfTestHelpers.sys.mjs"
);

async function checkApplicationScripts(checkScript) {
  // In debug builds, even on a fast machine, collecting the file list may take
  // more than 30 seconds, and parsing all files may take four more minutes.
  // For this reason, this test must be explicitly requested in debug builds by
  // using the "--setpref parse=<filter>" argument to mach.  You can specify:
  //  - A case-sensitive substring of the file name to test (slow).
  //  - A single absolute URI printed out by a previous run (fast).
  //  - An empty string to run the test on all files (slowest).
  let parseRequested = Services.prefs.prefHasUserValue("parse");
  let parseValue = parseRequested && Services.prefs.getCharPref("parse");
  if (SpecialPowers.isDebugBuild) {
    if (!parseRequested) {
      ok(true, `To run ${gTestPath} on debug builds, set --setpref parse=<filter>`);
      return;
    }
    // Request a 15 minutes timeout (30 seconds * 30) for debug builds.
    requestLongerTimeout(30);
  }

  let uris;
  // If an absolute URI is specified on the command line, use it immediately.
  if (parseValue && parseValue.includes(":")) {
    uris = [NetUtil.newURI(parseValue)];
  } else {
    // This asynchronously produces a list of URLs (sadly, mostly sync on our
    // test infrastructure because it runs against jarfiles there, and
    // our zipreader APIs are all sync)
    let startTimeMs = Date.now();
    info("Collecting URIs");
    uris = await getApplicationResourceURIs([".js", ".mjs"]);
    info("Collected URIs in " + (Date.now() - startTimeMs) + "ms");

    // Apply the filter specified on the command line, if any.
    if (parseValue) {
      uris = uris.filter(uri => uri.spec.includes(parseValue));
    }
  }

  // Normally we would use reflect.sys.mjs to get Reflect.parse. However, if
  // we do that, then all the AST data is allocated in reflect.sys.mjs's
  // zone. That exposes a bug in our GC. The GC collects reflect.sys.mjs's
  // zone but not the zone in which our test code lives (since no new
  // data is being allocated in it). The cross-compartment wrappers in
  // our zone that point to the AST data never get collected, and so the
  // AST data itself is never collected. We need to GC both zones at
  // once to fix the problem.
  const init = Cc["@mozilla.org/jsreflect;1"].createInstance();
  init();

  const checked = await PerfTestHelpers.throttledMapPromises(uris, async uri => {
    if (uri.spec.endsWith("/browser/content/browser/places/controller.js")) {
      info("Not checking allowlisted " + uri.spec);
      return false;
    }

    let source = uri.spec;
    let target =
      uri.filePath.endsWith(".mjs") ||
      uri.filePath.endsWith("/certviewer/vendor/pkijs.js")
        ? "module"
        : "script";
    try {
      info(`Checking ${target} ${source}`);
      let text = await fetchFile(source, "application/javascript");
      checkScript(text, { source, target });
      return true;
    } catch (ex) {
      ok(false, `Script error reading ${source}: ${ex}`);
      return false;
    }
  });
  ok(checked.some(Boolean), "Read at least one non-allowlisted script");
}

/**
 * Collect matching files from application resources, including bundled archives.
 *
 * @param extensions the file extensions to scan (Array or string).
 */
async function getApplicationResourceURIs(extensions) {
  if (!Array.isArray(extensions)) {
    extensions = [extensions];
  }
  const resourceDir = Services.dirsvc.get("XREAppResources", Ci.nsIFile);
  let dirQueue = [resourceDir.path];
  let uris = [];
  while (dirQueue.length) {
    let nextDir = dirQueue.shift();
    let { subdirs, files } = await iterateOverPath(nextDir, extensions);
    dirQueue.push(...subdirs);
    uris.push(...files);
  }
  Assert.ok(uris.length, `Found application resources matching ${extensions}`);
  return uris;
}

/**
 * Iterate over the children of |path| and find subdirectories and files with
 * the given extension.
 *
 * This function recurses into ZIP and JAR archives as well.
 *
 * @param {string} path The path to check.
 * @param {string[]} extensions The file extensions we're interested in.
 *
 * @returns {Promise<object>}
 *           A promise that resolves to an object containing the following
 *           properties:
 *           - files: an array of nsIURIs corresponding to
 *             files that match the extensions passed
 *           - subdirs: an array of paths for subdirectories we need to recurse
 *             into (handled by getApplicationResourceURIs above)
 */
async function iterateOverPath(path, extensions) {
  const children = await IOUtils.getChildren(path);

  const files = [];
  const subdirs = [];

  for (const entry of children) {
    let stat;
    try {
      stat = await IOUtils.stat(entry);
    } catch (error) {
      if (error.name === "NotFoundError") {
        // Ignore symlinks from prior builds to subsequently removed files
        continue;
      }
      throw error;
    }

    if (stat.type === "directory") {
      subdirs.push(entry);
    } else if (extensions.some(extension => entry.endsWith(extension))) {
      if (await IOUtils.exists(entry)) {
        const spec = PathUtils.toFileURI(entry);
        files.push(Services.io.newURI(spec));
      }
    } else if (
      entry.endsWith(".ja") ||
      entry.endsWith(".jar") ||
      entry.endsWith(".zip") ||
      entry.endsWith(".xpi")
    ) {
      const file = new LocalFile(entry);
      for (const extension of extensions) {
        files.push(...generateEntriesFromJarFile(file, extension));
      }
    }
  }

  return { files, subdirs };
}

/* Helper function to generate a URI spec (NB: not an nsIURI yet!)
 * given an nsIFile object */
function getURLForFile(file) {
  let fileHandler = Services.io.getProtocolHandler("file");
  fileHandler = fileHandler.QueryInterface(Ci.nsIFileProtocolHandler);
  return fileHandler.getURLSpecFromActualFile(file);
}

/**
 * A generator that generates nsIURIs for particular files found in jar files
 * like omni.ja.
 *
 * @param jarFile an nsIFile object for the jar file that needs checking.
 * @param extension the extension we're interested in.
 */
function* generateEntriesFromJarFile(jarFile, extension) {
  let zr = new ZipReader(jarFile);
  const kURIStart = getURLForFile(jarFile);

  for (let entry of zr.findEntries("*" + extension + "$")) {
    // Ignore the JS cache which is stored in omni.ja
    if (entry.startsWith("jsloader") || entry.startsWith("jssubloader")) {
      continue;
    }
    let entryURISpec = "jar:" + kURIStart + "!/" + entry;
    yield Services.io.newURI(entryURISpec);
  }
  zr.close();
}

function fetchFile(uri, mimeType) {
  return new Promise(resolve => {
    let xhr = new XMLHttpRequest();
    xhr.responseType = "text";
    xhr.open("GET", uri, true);
    if (mimeType) {
      xhr.overrideMimeType(mimeType);
    }
    xhr.onreadystatechange = function () {
      if (this.readyState != this.DONE) {
        return;
      }
      try {
        resolve(this.responseText);
      } catch (ex) {
        ok(false, `Script error reading ${uri}: ${ex}`);
        resolve("");
      }
    };
    xhr.onerror = error => {
      ok(false, `XHR error reading ${uri}: ${error}`);
      resolve("");
    };
    xhr.send(null);
  });
}
