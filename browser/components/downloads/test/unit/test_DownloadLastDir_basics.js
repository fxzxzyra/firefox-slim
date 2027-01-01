/* Any copyright is dedicated to the Public Domain.
 * https://creativecommons.org/publicdomain/zero/1.0/ */

// Basic test for setting and retrieving a download last dir.
// More complex tests can be found in browser/components/privatebrowsing/.

const SAVE_PER_SITE_PREF_BRANCH = "browser.download.lastDir";
const SAVE_PER_SITE_PREF = SAVE_PER_SITE_PREF_BRANCH + ".savePerSite";

let { DownloadLastDir } = ChromeUtils.importESModule(
  "resource://gre/modules/DownloadLastDir.sys.mjs"
);

add_task(
  {
    pref_set: [[SAVE_PER_SITE_PREF, true]],
  },
  async function test() {
    let downloadLastDir = new DownloadLastDir(null);

    let unknownUri = Services.io.newURI("https://unknown.org/");
    Assert.deepEqual(
      await downloadLastDir.getFileAsync(unknownUri),
      null,
      "Untracked URI, no pref set"
    );

    const [dir1, dir2, dir3, dir4] = Array.from({ length: 4 }, () => {
      const dir = FileTestUtils.getTempFile("download");
      dir.create(Ci.nsIFile.DIRECTORY_TYPE, FileUtils.PERMS_DIRECTORY);
      return dir;
    });

    let uri1 = Services.io.newURI("https://test1.moz.org");
    downloadLastDir.setFile(uri1, dir1);
    let uri2 = Services.io.newURI("https://test2.moz.org");
    downloadLastDir.setFile(uri2, dir2);
    downloadLastDir.setFile(null, dir3);
    Assert.equal(
      (await downloadLastDir.getFileAsync(uri1)).path,
      dir1.path,
      "Check common URI"
    );
    Assert.equal(
      (await downloadLastDir.getFileAsync(uri2)).path,
      dir2.path,
      "Check common URI"
    );
    Assert.equal(downloadLastDir.file.path, dir3.path, "No URI");
    Assert.equal(
      (await downloadLastDir.getFileAsync(unknownUri)).path,
      dir3.path,
      "Untracked URI, pref set"
    );

    info("Check clearHistory removes all data");
    const cps = Cc["@mozilla.org/content-pref/service;1"].getService(
      Ci.nsIContentPrefService2
    );
    const { promise, resolve } = Promise.withResolvers();
    const observer = { onContentPrefRemoved: resolve };
    cps.addObserverForName(SAVE_PER_SITE_PREF_BRANCH, observer);
    try {
      Services.obs.notifyObservers(null, "browser:purge-session-history");
      await promise;
    } finally {
      cps.removeObserverForName(SAVE_PER_SITE_PREF_BRANCH, observer);
    }
    Assert.deepEqual(
      await downloadLastDir.getFileAsync(uri1),
      null,
      "Check common URI after clear history returns null"
    );
    Assert.deepEqual(
      await downloadLastDir.getFileAsync(uri2),
      null,
      "Check common URI after clear history returns null"
    );
    Assert.deepEqual(
      await downloadLastDir.getFileAsync(unknownUri),
      null,
      "Check untracked URI after clear history returns null"
    );

    // file: URIs should all point to the same folder.
    downloadLastDir.setFile("file:///home/user/test.txt", dir4);
    downloadLastDir.setFile(null, dir3);
    Assert.equal(
      (await downloadLastDir.getFileAsync("file:///tmp/image.png")).path,
      dir4.path,
      "Files in different directories share a download folder"
    );

    // data: URIs should point to a folder per mime-type.
    // Unspecified mime-type is handled as text/plain.
    let dataUri1 = Services.io.newURI("data:text/plain;charset=UTF-8,1234");
    downloadLastDir.setFile(dataUri1, dir1);
    let dataUri2 = Services.io.newURI("data:image/png;base64,1234");
    Assert.equal(
      (await downloadLastDir.getFileAsync(dataUri2)).path,
      dir1.path,
      "Check data URI"
    );
    let dataUri3 = Services.io.newURI("data:image/png,5678");
    downloadLastDir.setFile(dataUri3, dir2);
    downloadLastDir.setFile(null, dir3);
    Assert.equal(
      (await downloadLastDir.getFileAsync(dataUri2)).path,
      dir2.path,
      "Data URI was changed, same mime-type"
    );
    Assert.equal(
      (await downloadLastDir.getFileAsync(dataUri1)).path,
      dir1.path,
      "Data URI was not changed, different mime-type"
    );
    let dataUri4 = Services.io.newURI("data:,");
    Assert.equal(
      (await downloadLastDir.getFileAsync(dataUri4)).path,
      dir1.path,
      "Data URI defaults to text/plain"
    );
    downloadLastDir.setFile(null, dir4);
    let unknownDataUri = Services.io.newURI("data:application/zip,");
    Assert.deepEqual(
      (await downloadLastDir.getFileAsync(unknownDataUri)).path,
      dir4.path,
      "Untracked data URI"
    );
    Assert.equal(
      (await downloadLastDir.getFileAsync(dataUri4)).path,
      dir1.path,
      "Data URI didn't change"
    );

    info("blob: URIs should point to a folder based on their origin.");
    const webBlob = Services.io.newURI(
      "blob:https://example.org/35d6a992-6e18-4957-8216-070c53b9bc83"
    );
    const resourceBlob = Services.io.newURI(
      "blob:resource://gre/ed645567-3eea-4ff1-94fd-efb04812afe0"
    );
    downloadLastDir.setFile(webBlob, dir1);
    downloadLastDir.setFile(resourceBlob, dir2);
    downloadLastDir.setFile(null, dir3);
    Assert.equal(
      (await downloadLastDir.getFileAsync("https://example.org/")).path,
      dir1.path,
      "A web blob shares its origin's directory"
    );
    const otherBlob = Services.io.newURI(
      "blob:resource://gre/35d6a992-6e18-4957-8216-070c53b9bc83"
    );
    Assert.equal(
      (await downloadLastDir.getFileAsync(otherBlob)).path,
      dir2.path,
      "Resource blobs with different identifiers share their origin's directory"
    );
    Assert.equal(
      (await downloadLastDir.getFileAsync("https://gre/")).path,
      dir3.path,
      "A web host with the same name does not share the resource directory"
    );
    Assert.equal(
      (await downloadLastDir.getFileAsync("blob:")).path,
      dir3.path,
      "An empty blob URL falls back to the last directory"
    );
  }
);
