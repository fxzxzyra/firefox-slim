/* Any copyright is dedicated to the Public Domain.
 * http://creativecommons.org/publicdomain/zero/1.0/ */

const { EventEmitter } = ChromeUtils.importESModule(
  "resource://gre/modules/EventEmitter.sys.mjs"
);

add_task(function test_listeners() {
  testEmitter(new EventEmitter());

  const decorated = {};
  EventEmitter.decorate(decorated);
  testEmitter(decorated);
});

function testEmitter(emitter) {
  // emit catches listener exceptions, so check the results after dispatch.
  const calls = [];
  function next(...args) {
    calls.push(args);
    emitter.off("next", next);
  }
  emitter.on("next", next);
  emitter.emit("next", "abc", "def");
  emitter.emit("next");
  Assert.deepEqual(calls, [["next", "abc", "def"]]);

  let count = 0;
  emitter.once("onlyonce", () => {
    if (++count == 1) {
      emitter.emit("onlyonce");
    }
  });
  emitter.emit("onlyonce");
  emitter.emit("onlyonce");
  Assert.equal(count, 1, "A once listener is removed before it runs");

  emitter.once("next", next);
  emitter.off("next", next);
  emitter.emit("next");
  Assert.equal(calls.length, 1, "off removes the original once listener");

  const order = [];
  const removed = () => order.push("removed");
  emitter.on("tick", () => order.push("first"));
  emitter.on("tick", () => {
    order.push("second");
    emitter.off("tick", removed);
    throw new Error("Test listener failure");
  });
  emitter.on("tick", removed);
  emitter.on("tick", () => order.push("last"));

  emitter.emit("tick");
  Assert.deepEqual(
    order,
    ["first", "second", "last"],
    "Dispatch skips removed listeners and continues after exceptions"
  );
}

add_task(async function test_once_promise() {
  const emitter = new EventEmitter();
  const pending = emitter.once("thing");
  const values = [];
  const before = pending.then(value => values.push(value));
  emitter.emit("thing", "first", "ignored");
  const after = pending.then(value => values.push(value));
  emitter.emit("thing", "second");

  Assert.deepEqual(values, [], "Callbacks run asynchronously");
  await Promise.all([before, after]);
  Assert.deepEqual(values, ["first", "first"]);

  let otherCalled = false;
  const other = emitter.once("other").then(() => {
    otherCalled = true;
  });
  const empty = emitter.once("empty");
  emitter.emit("empty");
  Assert.equal(await empty, undefined, "An event can have no arguments");
  Assert.ok(!otherCalled, "An unrelated event remains pending");
  emitter.emit("other");
  await other;
});
