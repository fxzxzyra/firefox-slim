/* Any copyright is dedicated to the Public Domain.
 * http://creativecommons.org/publicdomain/zero/1.0/ */

"use strict";

add_task(function test_environment_utf8() {
  const name = "MOZ_TEST_NATIVE_UTF8_环境";
  const previous = Services.env.get(name);
  registerCleanupFunction(() => Services.env.set(name, previous));

  for (const value of ["café", "环境 🦊", ""]) {
    Services.env.set(name, value);
    Assert.equal(Services.env.get(name), value);
    Assert.equal(Services.env.exists(name), !!value.length);
  }
});

add_task(function test_file_url_native_bytes() {
  const directory = do_get_profile();
  const handler = Services.io
    .getProtocolHandler("file")
    .QueryInterface(Ci.nsIFileProtocolHandler);
  const root = Services.io.newFileURI(directory).spec;
  const filename = "café-环境-🦊.txt";
  const unicode = directory.clone();
  unicode.append(filename);
  unicode.create(Ci.nsIFile.NORMAL_FILE_TYPE, 0o600);
  registerCleanupFunction(() => unicode.remove(false));

  const uri = Services.io.newFileURI(unicode);
  Assert.equal(decodeURIComponent(uri.spec.slice(root.length)), filename);
  Assert.equal(unicode.leafName, filename);
  Assert.ok(handler.getFileFromURLSpec(uri.spec).equals(unicode));

  const native = handler.getFileFromURLSpec(root + "native-%80-%FF");
  native.create(Ci.nsIFile.NORMAL_FILE_TYPE, 0o600);
  registerCleanupFunction(() => native.remove(false));
  const nativeURI = Services.io.newFileURI(native);
  Assert.equal(nativeURI.spec.slice(0, root.length), root);
  Assert.equal(nativeURI.spec.slice(root.length).toLowerCase(), "native-%80-%ff");
  Assert.ok(handler.getFileFromURLSpec(nativeURI.spec).equals(native));
});

add_task(function test_create_unique_utf8_boundary() {
  const requested = "🦊".repeat(80) + ".txt";
  const file = do_get_profile().clone();
  file.append(requested);
  file.createUnique(Ci.nsIFile.NORMAL_FILE_TYPE, 0o600);
  registerCleanupFunction(() => file.remove(false));

  Assert.ok(file.exists());
  Assert.less(file.leafName.length, requested.length);
  Assert.ok(file.leafName.startsWith("🦊"));
  Assert.ok(file.leafName.endsWith(".txt"));
  Assert.ok(!file.leafName.includes("\uFFFD"));
});
