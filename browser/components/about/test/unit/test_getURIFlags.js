function run_test() {
  for (const page of ["home", "newtab"]) {
    const contract = `@mozilla.org/network/protocol/about;1?what=${page}`;
    const aboutModule = Cc[contract].getService(Ci.nsIAboutModule);
    const uri = Services.io.newURI(
      `about:${page.toUpperCase()}?source=test#top`
    );
    const flags = aboutModule.getURIFlags(uri);

    Assert.equal(aboutModule.getChromeURI(uri).spec, "about:blank");

    ok(
      flags & Ci.nsIAboutModule.URI_SAFE_FOR_UNTRUSTED_CONTENT,
      `about:${page} remains safe for untrusted content`
    );
    ok(
      flags & Ci.nsIAboutModule.URI_CAN_LOAD_IN_CHILD,
      `about:${page} can load in a child process`
    );
    ok(
      !(flags & Ci.nsIAboutModule.URI_MUST_LOAD_IN_CHILD),
      `about:${page} does not require a child process`
    );
  }
}
