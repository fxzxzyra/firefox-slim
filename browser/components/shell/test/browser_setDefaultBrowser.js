/* Any copyright is dedicated to the Public Domain.
 * http://creativecommons.org/publicdomain/zero/1.0/ */

ChromeUtils.defineESModuleGetters(this, {
  sinon: "resource://testing-common/Sinon.sys.mjs",
});

const setDefaultStub = sinon.stub();
sinon.stub(ShellService, "shellService").value({
  setDefaultBrowser: setDefaultStub,
});

registerCleanupFunction(() => {
  sinon.restore();
});

add_task(async function set_default_browser() {
  await ShellService.setDefaultBrowser(false);

  Assert.ok(
    setDefaultStub.calledOnceWithExactly(false),
    "Set the default browser through the native shell service"
  );
  Assert.ok(
    ShellService.attemptedSetDefaultThisSession,
    "Recorded the default-browser attempt for this session"
  );
});
