/* Any copyright is dedicated to the Public Domain.
   http://creativecommons.org/publicdomain/zero/1.0/ */

const { TestUtils } = ChromeUtils.importESModule(
  "resource://testing-common/TestUtils.sys.mjs"
);
const {
  CallbackInterfaceNumbers,
  Failure1,
  invokeTestCallbackInterfaceNoop,
  invokeTestCallbackInterfaceGetValue,
  invokeTestCallbackInterfaceSetValue,
  invokeTestCallbackInterfaceThrowIfEqual,
  TestCallbackInterface,
  UniffiSkipJsTypeCheck,
  UnitTestObjs,
} = ChromeUtils.importESModule(
  "moz-src:///toolkit/components/uniffi-bindgen-gecko-js/tests/generated/RustUniffiBindingsTests.sys.mjs"
);

class Callback extends TestCallbackInterface {
  constructor(value) {
    super();
    this.value = value;
  }

  noop() {}

  getValue() {
    return this.value;
  }

  setValue(value) {
    this.value = value;
  }

  throwIfEqual(numbers) {
    if (numbers.a === numbers.b) {
      throw new Failure1();
    }
    return numbers;
  }
}

add_task(async function test_sync_callback() {
  const handler = UnitTestObjs.uniffiCallbackHandlerTestCallbackInterface;
  Assert.ok(!handler.hasRegisteredCallbacks());

  const cbi = new Callback(42);
  invokeTestCallbackInterfaceNoop(cbi);
  Assert.equal(invokeTestCallbackInterfaceGetValue(cbi), 42);
  invokeTestCallbackInterfaceSetValue(cbi, 43);
  Assert.equal(invokeTestCallbackInterfaceGetValue(cbi), 43);

  const numbers = new CallbackInterfaceNumbers({ a: 10, b: 11 });
  Assert.deepEqual(
    invokeTestCallbackInterfaceThrowIfEqual(cbi, numbers),
    numbers
  );
  Assert.throws(
    () =>
      invokeTestCallbackInterfaceThrowIfEqual(
        cbi,
        new CallbackInterfaceNumbers({ a: 10, b: 10 })
      ),
    e => e instanceof Failure1
  );

  await TestUtils.waitForCondition(
    () => !handler.hasRegisteredCallbacks(),
    "Rust should release the callback after the last invocation"
  );
});

add_task(async function test_argument_lowering_failure() {
  const handler = UnitTestObjs.uniffiCallbackHandlerTestCallbackInterface;
  const cbi = new Callback(42);
  const invalidU32Value = 2 ** 48;
  Assert.throws(
    () => invokeTestCallbackInterfaceSetValue(cbi, invalidU32Value),
    e => e.name === "TypeError"
  );
  Assert.ok(!handler.hasRegisteredCallbacks());

  // Bypass JS validation so C++ must release the already lowered callback.
  Assert.throws(
    () =>
      invokeTestCallbackInterfaceSetValue(
        cbi,
        new UniffiSkipJsTypeCheck(invalidU32Value)
      ),
    e => e.name === "RangeError"
  );
  Assert.equal(cbi.getValue(), 42);
  await TestUtils.waitForCondition(
    () => !handler.hasRegisteredCallbacks(),
    "Argument conversion failure should release the callback"
  );
});
