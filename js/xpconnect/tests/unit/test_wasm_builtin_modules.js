/* Any copyright is dedicated to the Public Domain.
   http://creativecommons.org/publicdomain/zero/1.0/ */

add_task(function test_builtin_vector_memory() {
  const module = Cu.getJSTestingFunctions().wasmBuiltinI8VecMul();
  const memory = new WebAssembly.Memory({ initial: 1 });
  const { i8vecmul } = new WebAssembly.Instance(module, {
    "": { memory },
  }).exports;
  const bytes = new Uint8Array(memory.buffer);
  bytes.set([2, 3, 4, 5]);
  i8vecmul(4, 0, 2, 2);
  Assert.deepEqual([...bytes.slice(4, 6)], [8, 15]);
  Assert.throws(() => i8vecmul(bytes.length - 1, 0, 2, 2), WebAssembly.RuntimeError);

  const shared = new WebAssembly.Memory({ shared: true, initial: 1, maximum: 1 });
  Assert.throws(
    () => new WebAssembly.Instance(module, { "": { memory: shared } }),
    WebAssembly.LinkError
  );
});

add_task(async function test_builtin_string_imports() {
  // (module (import "wasm:js-string" "length" (func (param externref) (result i32)))
  //         (export "length" (func 0)))
  const bytes = new Uint8Array([
    0, 97, 115, 109, 1, 0, 0, 0,
    1, 6, 1, 96, 1, 111, 1, 127,
    2, 25, 1, 14, 119, 97, 115, 109, 58, 106, 115, 45, 115, 116, 114, 105, 110, 103,
    6, 108, 101, 110, 103, 116, 104, 0, 0,
    7, 10, 1, 6, 108, 101, 110, 103, 116, 104, 0, 0,
  ]);
  const imports = new Proxy({}, {
    get() {
      throw new Error("Builtin imports must not read the host import object");
    },
  });
  const options = { builtins: ["js-string"] };
  const module = new WebAssembly.Module(bytes, options);
  const instance = new WebAssembly.Instance(module, imports);
  Assert.equal(instance.exports.length("browser"), 7);
  Assert.equal(instance.exports.length("a\u{1f600}"), 3);

  const asyncInstance = (await WebAssembly.instantiate(bytes, imports, options)).instance;
  Assert.equal(asyncInstance.exports.length(""), 0);
});

add_task(function test_builtin_string_constants() {
  // (module (import "strings" "hello" (global externref)) (export "value" (global 0)))
  const bytes = new Uint8Array([
    0, 97, 115, 109, 1, 0, 0, 0,
    2, 18, 1, 7, 115, 116, 114, 105, 110, 103, 115, 5, 104, 101, 108, 108, 111, 3, 111, 0,
    7, 9, 1, 5, 118, 97, 108, 117, 101, 3, 0,
  ]);
  const module = new WebAssembly.Module(bytes, { importedStringConstants: "strings" });
  const instance = new WebAssembly.Instance(module, new Proxy({}, {
    get() {
      throw new Error("Builtin constants must not read the host import object");
    },
  }));
  Assert.equal(instance.exports.value.value, "hello");
});
