const module = wasmBuiltinI8VecMul();
const memory = new WebAssembly.Memory({ shared: true, initial: 1, maximum: 1 });
assertErrorMessage(
  () => new WebAssembly.Instance(module, { "": { memory } }),
  WebAssembly.LinkError,
  /imported shared memory but unshared required/
);
